import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditResult,
  AuditSource,
  GuildRole,
  type GuildClass,
} from '@guild/shared/enums';
import {
  classSyncSchema,
  type ClassSync,
  type CreateCharacterInput,
  type GuildId,
  type GuildMember,
  type MemberChange,
  type UpdateCharacterInput,
} from '@guild/shared/schemas';

import {
  Clock,
  UNKNOWN_GUILD,
  type JwtPayload,
  type RequestActor,
} from '../../common';
import { verifyResponse } from '../../config';
import {
  PrismaService,
  type PrismaTransactionClient,
} from '../../infrastructure/prisma/prisma.service';
import { isRecordNotFound } from '../../infrastructure/prisma/is-record-not-found';
import { isUniqueViolation } from '../../infrastructure/prisma/is-unique-violation';
import { AuditService } from '../audit/audit.public';
import { isSessionLocked } from '../battle-sessions/battle-sessions.public';
import { GuildsService } from '../guilds/guilds.public';
import { toGuildMember, type GuildMemberRow } from './characters.codec';
import { generateId } from './characters.lib';
import { toMemberSnapshot } from './member-snapshot';
import { MAX_GUILD_LEADERS, memberWriteDenial } from './member-write-policy';
import { roleAfterMove } from './role-after-move';

/** Why a member changed Guild: their own sign-in, or an Admin picking a Guild by hand. */
export type GuildMoveCause = 'SIGN_IN' | 'ADMIN';

/** Hands the before and after of a member change to whoever audits the request. */
export type ReportChange = (change: MemberChange) => void;

/** The Discord profile and the confirmed answers a "Hoàn tất hồ sơ" step turns into a member. */
export interface NewRegistrant {
  guildId: GuildId;
  name: string;
  guildClass: GuildClass;
  discordId: string;
  discordUsername: string;
  discordAvatar: string | null;
}

/** Column name as it appears in both Prisma conflict shapes, and inside `Character_discordId_key`. */
const DISCORD_ID_COLUMN = 'discordId';

/** The parts of a P2002 `meta` that name the constraint, across Prisma's two reporting shapes. */
interface PrismaConflictMeta {
  /** Present without a driver adapter: the conflicting column names. */
  target?: string[];
  /** Present with a driver adapter: the database's own constraint name. */
  driverAdapterError?: {
    cause?: { constraint?: { index?: string } };
  };
}

/** A member row before and after a Guild move. */
interface GuildMove {
  member: GuildMemberRow;
  moved: GuildMemberRow;
}

/** The action an automatic Guild move at sign-in is logged under. */
const SIGN_IN_MOVE_ACTION = 'Chuyển bang lúc đăng nhập';

/**
 * The action of the destination Guild's line when an Admin moves a member on the web. The source
 * Guild already has the request's own entry.
 */
const ADMIN_MOVE_ACTION = 'Chuyển bang trên tab Thành viên';

/** Shared message for a missing id. */
const NOT_FOUND = 'Không tìm thấy thành viên.';

/** Message when the Discord ID already belongs to another member. */
const DISCORD_ID_TAKEN = 'Discord ID này đã được gán cho thành viên khác.';

/** Message when the change would leave the guild with no admin at all. */
const LAST_ADMIN =
  'Đây là ADMIN cuối cùng. Hãy chỉ định một ADMIN khác trước khi hạ quyền hoặc xoá.';

/** Message when the row's role changed between reading it and writing it. */
const ROW_CHANGED =
  'Thành viên vừa được thay đổi bởi người khác. Hãy tải lại rồi thử lại.';

/** Message when a non-Admin tries to move a member to another Guild. */
const GUILD_FIELD_ADMIN_ONLY = 'Chỉ ADMIN được đổi bang của thành viên.';

/** Message when appointing one more Guild Leader would pass the cap. */
const LEADERS_FULL = `Bang này đã đủ ${MAX_GUILD_LEADERS} Đương Gia. Hãy bãi nhiệm một người trước khi phong thêm.`;

/** Advisory-lock key prefix serialising Guild Leader appointments within one Guild. */
const LEADER_LOCK_PREFIX = 'guild-leaders:';

/** Message when Grants are sent for someone who is not, or is not becoming, a Manager. */
const GRANTS_NEED_MANAGER = 'Chỉ vai Quản lý mới được cấp quyền riêng.';

/**
 * Member CRUD for admins - the controller locks every endpoint behind JwtAuthGuard. The member
 * routes act on the active Guild only: a row of another Guild reads as missing, never as forbidden,
 * so its existence does not leak.
 */
@Injectable()
export class CharactersService {
  private readonly logger = new Logger(CharactersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly guilds: GuildsService,
    private readonly clock: Clock,
    private readonly audit: AuditService,
  ) {}

  /**
   * List the members of one Guild with their Discord identity - the admin screen's shape.
   * @param guildId - The active Guild
   * @returns The Guild's members ordered by name
   */
  async list(guildId: GuildId): Promise<GuildMember[]> {
    const rows = await this.prisma.character.findMany({
      where: { guildId },
      orderBy: { name: 'asc' },
    });

    return rows.map(toGuildMember);
  }

  /**
   * Raw member rows of one Guild, for a caller that applies its own codec.
   * `list()` would hand out `discordId` and `lastLoginAt`, which only the admin screen may read.
   * @param guildId - The Guild whose members are read
   * @returns The Guild's Character rows ordered by name
   */
  async listRowsInGuild(guildId: GuildId): Promise<GuildMemberRow[]> {
    return this.prisma.character.findMany({
      where: { guildId },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Ids of every member still in one Guild.
   * Takes a client so a caller inside a transaction reads through that same client, instead of
   * opening a second connection seeing data from another moment.
   * @param client - Prisma client to read through; `PrismaService` outside a transaction, `tx` inside
   * @param guildId - The Guild whose members are read
   * @returns The set of member ids
   */
  async listIds(
    client: PrismaTransactionClient,
    guildId: GuildId,
  ): Promise<Set<string>> {
    const rows = await client.character.findMany({
      where: { guildId },
      select: { id: true },
    });

    return new Set(rows.map((row) => row.id));
  }

  /**
   * A member of the active Guild whose row the caller may edit, for a module that changes something
   * of theirs under the same rule as "Sửa thành viên".
   * @param guildId - The active Guild; a member of another Guild reads as missing
   * @param id - Member id
   * @param actor - The caller
   * @returns The member row
   * @throws NotFoundException when no such member exists in the active Guild
   * @throws ForbiddenException when `memberWriteDenial` refuses the row
   */
  async requireEditable(
    guildId: GuildId,
    id: string,
    actor: Pick<JwtPayload, 'role'>,
  ): Promise<GuildMemberRow> {
    const member = await this.prisma.character.findUnique({
      where: { id, guildId },
    });
    if (!member) throw new NotFoundException(NOT_FOUND);
    refuseWhenDenied(
      memberWriteDenial(
        actor.role,
        { role: member.role as GuildRole },
        undefined,
      ),
    );

    return member;
  }

  /**
   * Add a member to the active Guild; the id is system-generated.
   * @param guildId - The active Guild, which the member joins
   * @param input - Name, class and optionally the Discord ID
   * @param onChange - Receives the new member's snapshot for the audit entry of the request
   * @returns The created member
   * @throws ConflictException when the Discord ID already belongs to another member
   */
  async create(
    guildId: GuildId,
    input: CreateCharacterInput,
    onChange?: ReportChange,
  ): Promise<GuildMember> {
    const member = await this.insertOnce(guildId, input);
    onChange?.({ before: null, after: toMemberSnapshot(member) });

    return member;
  }

  /**
   * Insert a member, retrying once when the generated id collided.
   * @param guildId - The Guild the member joins
   * @param input - Name, class and optionally the Discord ID
   * @returns The created member
   * @throws ConflictException when the Discord ID already belongs to another member
   */
  private async insertOnce(
    guildId: GuildId,
    input: CreateCharacterInput,
  ): Promise<GuildMember> {
    try {
      return await this.insert(guildId, input);
    } catch (error) {
      if (isDiscordIdViolation(error))
        throw new ConflictException(DISCORD_ID_TAKEN);
      // The random suffix collided with an existing id — regenerating once is enough.
      if (!isUniqueViolation(error)) throw error;

      return this.retryAfterIdCollision(guildId, input);
    }
  }

  /**
   * Second and last insert attempt, after a unique violation that did not name the Discord ID.
   * @param guildId - The Guild the member joins
   * @param input - Name, class and optionally the Discord ID
   * @returns The created member
   * @throws ConflictException when the retry hits a unique constraint too
   */
  private async retryAfterIdCollision(
    guildId: GuildId,
    input: CreateCharacterInput,
  ): Promise<GuildMember> {
    try {
      return await this.insert(guildId, input);
    } catch (error) {
      // `insert` generates a fresh id, so the primary key cannot collide twice on the same value,
      // and Character has exactly two unique constraints — a second P2002 is the Discord ID no
      // matter which shape Prisma reported it in. Answering 409 here is what stops the next change
      // to that shape from turning a taken Discord ID back into a 500, the way it already did once.
      if (isUniqueViolation(error))
        throw new ConflictException(DISCORD_ID_TAKEN);

      throw error;
    }
  }

  /**
   * Edit a member. The id never changes because other tables point at it.
   *
   * The role and the Grants belong to an Admin, or to a Guild Leader within what `memberWriteDenial`
   * allows (Member and Manager rows only); the Guild belongs to an Admin alone. Grants live only on
   * a Manager: a member who leaves that role has both lists emptied in the same write, so promoting them again
   * starts from nothing instead of quietly handing back what they once had.
   * @param guildId - The active Guild; a member of another Guild reads as missing
   * @param id - Member id
   * @param input - Fields to change
   * @param actor - JWT payload of the caller
   * @param onChange - Receives the member before and after, for the audit entry of the request
   * @returns The updated member
   * @throws NotFoundException when no such member exists in the active Guild
   * @throws ForbiddenException when the caller sends a role or a Grant `memberWriteDenial` refuses,
   * a non-Admin sends a Guild, or the caller writes a row it refuses
   * @throws BadRequestException when Grants are sent for someone who is not a Manager, the Guild
   * sent does not exist, or this would demote the last admin
   * @throws ConflictException when the Discord ID already belongs to another member, or the
   * member's role changed between the checks and the write
   */
  async update(
    guildId: GuildId,
    id: string,
    input: UpdateCharacterInput,
    actor: JwtPayload & Pick<RequestActor, 'memberId'>,
    onChange?: ReportChange,
  ): Promise<GuildMember> {
    const current = await this.prisma.character.findUnique({
      where: { id, guildId },
    });
    if (!current) throw new NotFoundException(NOT_FOUND);
    const before = toMemberSnapshot(current);

    if (input.guildId !== undefined && actor.role !== GuildRole.ADMIN) {
      throw new ForbiddenException(GUILD_FIELD_ADMIN_ONLY);
    }
    const currentRole = current.role as GuildRole;
    // Grants belong to the role: sending one counts as setting the role the row keeps, so whoever
    // may not set a role may not send a Grant either.
    const requestedRole =
      input.role ?? (touchesGrants(input) ? currentRole : undefined);
    refuseWhenDenied(
      memberWriteDenial(actor.role, { role: currentRole }, requestedRole),
    );
    await this.ensureGuildExists(input.guildId);

    // The Guild never goes through `write`: `moveToGuild` is the one writer of `Character.guildId`,
    // so a manual move releases the formation cells and drops the Grants the same way a sign-in does.
    const { guildId: moveTo, ...fields } = input;
    const data = withGrantInvariant(fields, currentRole);

    try {
      if (moveTo === undefined || moveTo === guildId) {
        const row = await this.write({ id, guildId }, data, currentRole);
        onChange?.({ before, after: toMemberSnapshot(row) });

        return toGuildMember(row);
      }

      // The web always sends the current role, so only a different one is an appointment. It holds in
      // the destination, which is where a Guild Leader takes a seat.
      const isAppointment =
        data.role !== undefined && data.role !== currentRole;
      // One transaction, so a move that fails leaves the field edits unwritten too.
      const now = this.clock.now();
      const { row, change } = await this.prisma.$transaction(async (tx) => {
        const written = await this.write(
          { id, guildId },
          data,
          currentRole,
          tx,
          moveTo,
        );

        return {
          row: written,
          change: await this.moveInTransaction(
            tx,
            id,
            moveTo,
            now,
            isAppointment,
          ),
        };
      });
      if (change) await this.afterMove(change, moveTo, 'ADMIN', now);
      const moved = change?.moved ?? row;
      const after = toMemberSnapshot(moved);
      onChange?.({ before, after });
      // The request's own entry sits in the source Guild; the destination Guild's leader needs one too.
      await this.audit.record({
        actor: {
          discordId: actor.sub,
          role: actor.role,
          memberId: actor.memberId ?? null,
        },
        guildId: moveTo,
        source: AuditSource.WEB,
        action: ADMIN_MOVE_ACTION,
        targetId: id,
        payload: moveOf(guildId, moveTo),
        change: { before, after },
        result: AuditResult.SUCCESS,
      });

      return toGuildMember(moved);
    } catch (error) {
      // The only unique constraint that can break here is discordId — the id is not in `data`.
      if (isUniqueViolation(error))
        throw new ConflictException(DISCORD_ID_TAKEN);
      // `write` filters on the role that was judged; a miss means someone changed it in between.
      if (isRecordNotFound(error)) throw new ConflictException(ROW_CHANGED);
      throw error;
    }
  }

  /**
   * Apply the update, guarding the admin count and the Guild Leader cap only when the change can
   * break them. A rename must not cost a COUNT, and a role staying `ADMIN` removes nobody.
   * @param target - Member id and the Guild it was read in; the write only lands while the row is
   * still there
   * @param data - Fields to write, already checked
   * @param judgedRole - The role the checks were made against; the write only lands while the row
   * still holds it, so the rank rule and the Grant invariant judge the row that changes
   * @param tx - The caller's transaction to write in, when the write is one step of a larger one
   * @param leaderGuildId - The Guild a new Guild Leader takes a seat in: the destination when the
   * same save moves the member
   * @returns The updated Character row
   * @throws BadRequestException when this would demote the last admin, or appoint a Guild Leader
   * past the cap
   */
  private async write(
    target: { id: string; guildId: GuildId },
    data: UpdateCharacterInput,
    judgedRole: GuildRole,
    tx?: PrismaTransactionClient,
    leaderGuildId: GuildId = target.guildId,
  ): Promise<GuildMemberRow> {
    const where = { ...target, role: judgedRole };

    if (
      data.role === undefined ||
      data.role === judgedRole ||
      data.role === GuildRole.ADMIN
    ) {
      return (tx ?? this.prisma).character.update({ where, data });
    }

    const guarded = async (db: PrismaTransactionClient) => {
      await this.ensureNotLastAdmin(db, target.id);
      if (data.role === GuildRole.GUILD_LEADER) {
        await this.ensureLeaderSeat(db, leaderGuildId);
      }

      return db.character.update({ where, data });
    };

    return tx ? guarded(tx) : this.prisma.$transaction(guarded);
  }

  /**
   * Assert that one Guild still has a free Guild Leader seat, and hold it for this transaction.
   *
   * The count and the write after it must not interleave with another appointment in the same Guild
   * (two Admins at once), or both read four and the Guild ends with six. The advisory lock is keyed
   * by Guild, so the other Guild's appointments never wait, and released at commit or rollback.
   * @param tx - The transaction the appointment is written in
   * @param guildId - The Guild the new Guild Leader leads
   * @returns A promise resolving when a seat is free
   * @throws BadRequestException when the Guild already has the most Guild Leaders allowed
   */
  private async ensureLeaderSeat(
    tx: PrismaTransactionClient,
    guildId: GuildId,
  ): Promise<void> {
    const lockKey = `${LEADER_LOCK_PREFIX}${guildId}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

    const leaders = await tx.character.count({
      where: { guildId, role: GuildRole.GUILD_LEADER },
    });

    if (leaders >= MAX_GUILD_LEADERS) {
      throw new BadRequestException(LEADERS_FULL);
    }
  }

  /**
   * Look a member up by Discord ID — the entry point of the login flow.
   * Returns the whole row: `findUnique` on a unique column has already read it, and every caller
   * that only wanted the role was following up with a second read by id.
   * @param discordId - Discord ID read from the OAuth profile
   * @returns The member row, or null when nobody has this ID assigned
   */
  async findByDiscordId(discordId: string): Promise<GuildMemberRow | null> {
    return this.prisma.character.findUnique({ where: { discordId } });
  }

  /**
   * Look several members up by Discord ID in one read.
   * @param discordIds - Discord IDs to find
   * @returns The rows found, in no particular order; an ID nobody has is absent
   */
  async findByDiscordIds(discordIds: string[]): Promise<GuildMemberRow[]> {
    return this.prisma.character.findMany({
      where: { discordId: { in: discordIds } },
    });
  }

  /**
   * Read a whole member row by id.
   * @param id - Member id
   * @returns The Character row, or null when it does not exist
   */
  async findById(id: string): Promise<GuildMemberRow | null> {
    return this.prisma.character.findUnique({ where: { id } });
  }

  /**
   * Record the Discord name and the last login time, and overwrite the class from Discord.
   * Admins read the name on the Members screen to confirm the right person was assigned. The member's
   * name is never touched: it is the in-game name the player confirmed, not their Discord name.
   * @param id - Member id
   * @param discordUsername - Discord name just read
   * @param discordAvatar - Avatar hash just read, null on the default picture
   * @param at - Login time
   * @param guildClass - The class the player's single class role stands for; null keeps the stored one
   * @returns A promise resolving once written
   */
  async touchLogin(
    id: string,
    discordUsername: string,
    discordAvatar: string | null,
    at: Date,
    guildClass: GuildClass | null,
  ): Promise<void> {
    await this.prisma.character.update({
      where: { id },
      data: {
        discordUsername,
        discordAvatar,
        lastLoginAt: at,
        ...(guildClass && { guildClass }),
      },
    });
  }

  /**
   * Create the member a player confirmed in the "Hoàn tất hồ sơ" step, already signed in.
   * @param registrant - The Guild the role chose, the confirmed name and class, and the Discord profile
   * @returns A promise resolving once the member exists
   * @throws ConflictException when the Discord ID already belongs to a member, for instance an Admin
   * linked it by hand while the registration was pending
   */
  async register(registrant: NewRegistrant): Promise<void> {
    const member = await this.create(registrant.guildId, {
      name: registrant.name,
      guildClass: registrant.guildClass,
      discordId: registrant.discordId,
    });

    await this.touchLogin(
      member.id,
      registrant.discordUsername,
      registrant.discordAvatar,
      this.clock.now(),
      null,
    );
  }

  /**
   * Move a member to another Guild. The one writer of `Character.guildId`: a sign-in whose Discord
   * role changed and an Admin picking a Guild in the members tab both come here.
   *
   * In one transaction: the member takes the role {@link roleAfterMove} gives them (unless the save
   * that moves them also appoints a new one, see `update`), and leaves every
   * formation cell of the old Guild's battle days that are still to be played (the cell keeps its note,
   * as when someone answers "Không"). Attendance, POVs and cat races stay with their parents in the
   * old Guild; leave and Auto-attend follow the person.
   *
   * The release is written here and not through `TeamBuilderService.releaseCharacterFromSession`
   * because `team-builder` already depends on `characters`: importing it back would be a cycle. The
   * lock order matches that method (day row first, then its slots) so the two cannot deadlock.
   * @param memberId - The member to move
   * @param to - The destination Guild
   * @param cause - What triggered the move. A sign-in writes its own audit entry (source `SIGN_IN`),
   * with the member as the doer; an Admin's move is already the request's entry, which carries the
   * same before and after
   * @returns A promise resolving once moved; nothing happens when the member is already there
   * @throws NotFoundException when no such member exists
   */
  async moveToGuild(
    memberId: string,
    to: GuildId,
    cause: GuildMoveCause,
  ): Promise<void> {
    const now = this.clock.now();
    const change = await this.prisma.$transaction((tx) =>
      this.moveInTransaction(tx, memberId, to, now),
    );

    if (change === null) return;
    await this.afterMove(change, to, cause, now);
  }

  /**
   * The writes of a Guild move, for a caller that owns the transaction.
   * @param tx - The transaction to write in
   * @param memberId - The member to move
   * @param to - The destination Guild
   * @param now - The time the move happened
   * @param isAppointment - The same transaction already wrote a new role and its Grants, which the
   * member keeps instead of taking {@link roleAfterMove}
   * @returns The row before and after, null when the member is already in `to`
   * @throws NotFoundException when no such member exists
   */
  private async moveInTransaction(
    tx: PrismaTransactionClient,
    memberId: string,
    to: GuildId,
    now: Date,
    isAppointment = false,
  ): Promise<GuildMove | null> {
    const member = await tx.character.findUnique({ where: { id: memberId } });
    if (!member) throw new NotFoundException(NOT_FOUND);
    if (member.guildId === to) return null;

    await this.releaseUnplayedCells(tx, member.id, member.guildId, now);
    const moved = await tx.character.update({
      where: { id: memberId },
      data: {
        guildId: to,
        ...(!isAppointment && roleAfterMove(member.role as GuildRole)),
      },
    });

    return { member, moved };
  }

  /**
   * What follows a committed move: the log line, and a sign-in's own audit entries.
   * @param change - The row before and after
   * @param to - The destination Guild
   * @param cause - What triggered the move
   * @param now - The time the move happened
   * @returns A promise resolving once the entries are written
   */
  private async afterMove(
    change: GuildMove,
    to: GuildId,
    cause: GuildMoveCause,
    now: Date,
  ): Promise<void> {
    const { member, moved } = change;
    this.logger.log(
      `Member ${member.id} moved ${member.guildId} -> ${to} (${cause}).`,
    );
    if (cause !== 'SIGN_IN') return;

    const entry = {
      actor: {
        discordId: member.discordId ?? member.id,
        role: member.role as GuildRole,
        memberId: member.id,
        name: member.name,
      },
      source: AuditSource.SIGN_IN,
      action: SIGN_IN_MOVE_ACTION,
      targetId: member.id,
      payload: moveOf(member.guildId, to),
      change: {
        before: toMemberSnapshot(member),
        after: toMemberSnapshot(moved),
      },
      result: AuditResult.SUCCESS,
      // One shared time and payload tell an Admin reading every Guild that the two lines are one move.
      at: now,
    };
    await this.audit.record({ ...entry, guildId: to });
    await this.audit.record({ ...entry, guildId: member.guildId });
  }

  /**
   * Whether the class roles are set up, which makes a member's class an echo of Discord.
   * @returns true once at least one class has a role picked
   */
  async classSync(): Promise<ClassSync> {
    const roles = await this.guilds.classOfRole();

    return verifyResponse(classSyncSchema, {
      isSynced: roles.size > 0,
    } satisfies ClassSync);
  }

  /**
   * Delete a member: their attendance history goes with them, their formation slots keep their notes.
   *
   * `FormationSlot.characterId` is `SetNull`, so deleting a member empties the cells they occupied
   * instead of removing them - a note describes the position, not the person, which is the rule
   * `TeamBuilderService.releaseCharacterFromSession` already follows when someone answers "Không".
   * The cells that carried no note hold nothing once their occupant is gone, and `schema.prisma`
   * says such a cell has no row, so they are deleted here first.
   *
   * That `deleteMany` writes a table `team-builder` owns. It is here because the alternative is a
   * cycle: `team-builder` already depends on `characters` (`listIds`), so `characters` cannot import
   * it back, and a third module for one statement buys nothing. Both writes share one transaction,
   * so no read sees the member gone while their empty cells remain.
   *
   * @param guildId - The active Guild; a member of another Guild reads as missing
   * @param id - Member id
   * @param actor - The caller, an Admin or a Guild Leader
   * @param onChange - Receives the member as they were, for the audit entry of the request
   * @returns A promise resolving once they are deleted
   * @throws NotFoundException when no such member exists in the active Guild
   * @throws ForbiddenException when a Guild Leader deletes an Admin or a Guild Leader
   * @throws BadRequestException when this is the last admin
   */
  async remove(
    guildId: GuildId,
    id: string,
    actor: Pick<JwtPayload, 'role'>,
    onChange?: ReportChange,
  ): Promise<void> {
    const found = await this.prisma.character.findUnique({
      where: { id, guildId },
    });
    if (!found) throw new NotFoundException(NOT_FOUND);
    refuseWhenDenied(
      memberWriteDenial(
        actor.role,
        { role: found.role as GuildRole },
        undefined,
      ),
    );

    await this.prisma.$transaction(async (tx) => {
      // The guard runs before any write: the transaction would roll the deleteMany back anyway,
      // but refusing first keeps the rejected path from touching another module's table at all.
      await this.ensureNotLastAdmin(tx, id);

      await tx.formationSlot.deleteMany({
        where: { characterId: id, note: null },
      });

      await tx.character.delete({ where: { id } });
    });

    onChange?.({ before: toMemberSnapshot(found), after: null });
  }

  /**
   * Whether this member is in a Guild.
   * Used by other modules to check existence without touching the Character table.
   * @param guildId - The Guild the member must belong to
   * @param id - Member id
   * @returns true when the member exists in that Guild
   */
  async exists(guildId: GuildId, id: string): Promise<boolean> {
    const found = await this.prisma.character.findUnique({
      where: { id, guildId },
      select: { id: true },
    });

    return found !== null;
  }

  /**
   * Insert a new Character row with the generated id.
   * @param guildId - The Guild the member joins
   * @param input - Name, class and optionally the Discord ID
   * @returns The created member
   */
  private async insert(
    guildId: GuildId,
    input: CreateCharacterInput,
  ): Promise<GuildMember> {
    const row = await this.prisma.character.create({
      data: {
        id: generateId(input.name),
        guildId,
        name: input.name,
        guildClass: input.guildClass,
        discordId: input.discordId ?? null,
      },
    });

    return toGuildMember(row);
  }

  /**
   * Assert that losing this member does not leave the guild without an admin.
   *
   * Reads and counts through the client it is given, so a caller inside a transaction sees the same
   * state its own write will land on. Without that, two admins deleting each other at the same
   * moment both read "one other admin left" and both succeed, and the guild lands on zero - a state
   * only an env-variable change and a redeploy can undo.
   *
   * `DISCORD_ADMIN_IDS` is deliberately not counted. Those are infrastructure rescue IDs, not
   * `Character` rows; counting them would let the last real admin be demoted, which is the very
   * thing this guard exists to stop.
   *
   * @param client - Prisma client to read through, the same one the write will use
   * @param id - Member about to be demoted or deleted
   * @returns A promise resolving when the guild keeps at least one admin
   * @throws BadRequestException when this is the last admin
   */
  private async ensureNotLastAdmin(
    client: PrismaTransactionClient,
    id: string,
  ): Promise<void> {
    const target = await client.character.findUnique({
      where: { id },
      select: { role: true },
    });

    // Only losing an admin can empty the admin set. A guild running purely on rescue IDs has zero
    // admin rows, and deleting an ordinary member there must still work.
    if (target?.role !== GuildRole.ADMIN) return;

    const others = await client.character.count({
      where: { role: GuildRole.ADMIN, id: { not: id } },
    });

    if (others === 0) throw new BadRequestException(LAST_ADMIN);
  }

  /**
   * Take a member out of the formation cells of their Guild's battle days that are not yet played.
   * A cell with a note keeps it and loses its occupant; a cell without one has no row once empty. A
   * day whose formation changed gets its version bumped, so a stale draft cannot put the member back.
   * @param tx - The transaction of the move
   * @param memberId - The member leaving
   * @param guildId - The Guild they leave
   * @param now - The current moment, which decides which days are already played
   * @returns A promise resolving once every cell is released
   */
  private async releaseUnplayedCells(
    tx: PrismaTransactionClient,
    memberId: string,
    guildId: GuildId,
    now: Date,
  ): Promise<void> {
    const days = await tx.battleSession.findMany({
      where: {
        guildId,
        formationMatches: {
          some: { slots: { some: { characterId: memberId } } },
        },
      },
      select: { id: true, dateTime: true },
      orderBy: { id: 'asc' },
    });

    for (const day of days) {
      if (isSessionLocked(day.dateTime, now)) continue;

      // Lock the day row BEFORE its slots, the order `saveFormation` takes.
      await tx.$queryRaw`SELECT 1 FROM "BattleSession" WHERE "id" = ${day.id} FOR NO KEY UPDATE`;

      const held = { characterId: memberId, match: { sessionId: day.id } };
      const deleted = await tx.formationSlot.deleteMany({
        where: { ...held, note: null },
      });
      const cleared = await tx.formationSlot.updateMany({
        where: held,
        data: { characterId: null },
      });

      if (deleted.count + cleared.count === 0) continue;
      await tx.battleSession.update({
        where: { id: day.id },
        data: { formationVersion: { increment: 1 } },
      });
    }
  }

  /**
   * Assert that a Guild a member is being moved to exists.
   * @param guildId - The Guild sent in the body, undefined when the body moves nobody
   * @returns A promise resolving when there is nothing to check or the Guild exists
   * @throws BadRequestException when no Guild has this id
   */
  private async ensureGuildExists(guildId: GuildId | undefined): Promise<void> {
    if (guildId === undefined) return;

    const ids = await this.guilds.ids();
    if (!ids.includes(guildId)) throw new BadRequestException(UNKNOWN_GUILD);
  }
}

/**
 * The payload both lines of one Guild move carry, so the log names the source and the destination.
 * @param from - The Guild the member left
 * @param to - The Guild the member joined
 * @returns The payload
 */
function moveOf(from: GuildId, to: GuildId): GuildMovePayload {
  return { fromGuildId: from, toGuildId: to };
}

/** What names the two Guilds of a move in an audit line. */
interface GuildMovePayload {
  fromGuildId: GuildId;
  toGuildId: GuildId;
}

/**
 * Whether the input carries a Grant list.
 * @param input - Fields the caller sent
 * @returns true when it holds either list, even one equal to what is stored
 */
function touchesGrants(input: UpdateCharacterInput): boolean {
  return (
    input.capabilities !== undefined || input.grantedCommands !== undefined
  );
}

/**
 * Turn a refusal of the member write policy into a 403.
 * @param denial - What {@link memberWriteDenial} returned
 * @throws ForbiddenException carrying the refusal when there is one
 */
function refuseWhenDenied(denial: string | null): void {
  if (denial !== null) throw new ForbiddenException(denial);
}

/**
 * Apply the rule that only a Manager holds Grants: duplicates dropped, Grants for anyone else
 * refused, and both lists emptied when the role is being changed to something other than Manager.
 * @param input - Fields the caller sent
 * @param currentRole - The member's role before this write
 * @returns The fields to store
 * @throws BadRequestException when non-empty Grants meet a role that is not Manager
 */
function withGrantInvariant(
  input: UpdateCharacterInput,
  currentRole: GuildRole,
): UpdateCharacterInput {
  const role = input.role ?? currentRole;
  const capabilities = input.capabilities && uniqueOf(input.capabilities);
  const grantedCommands =
    input.grantedCommands && uniqueOf(input.grantedCommands);

  if (role === GuildRole.MANAGER) {
    return {
      ...input,
      ...(capabilities && { capabilities }),
      ...(grantedCommands && { grantedCommands }),
    };
  }

  if (capabilities?.length || grantedCommands?.length) {
    throw new BadRequestException(GRANTS_NEED_MANAGER);
  }

  return input.role === undefined
    ? input
    : { ...input, capabilities: [], grantedCommands: [] };
}

/**
 * Drop repeated values, keeping first occurrence order.
 * @param values - Values that may repeat
 * @returns The distinct values
 */
function uniqueOf<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

/**
 * Whether a unique violation is the one on `discordId` rather than on the primary key.
 * Only the id collision is worth retrying — a taken Discord ID is the caller's to fix.
 * @param error - The caught error
 * @returns true for P2002 naming the discordId column
 */
function isDiscordIdViolation(error: unknown): boolean {
  if (!isUniqueViolation(error)) return false;

  const { meta } = error as { meta?: PrismaConflictMeta };

  // Two shapes, because Prisma reports the offending constraint in two different places: through a
  // driver adapter (what this app uses) it is the constraint name, and without one it is the column
  // list. Reading only `target` is what made a taken Discord ID answer 500 instead of 409 — `create`
  // read it as an id collision and retried, on a conflict that could never resolve.
  const constraintName = meta?.driverAdapterError?.cause?.constraint?.index;
  const columns = meta?.target;

  return (
    (constraintName ?? '').includes(DISCORD_ID_COLUMN) ||
    (columns ?? []).includes(DISCORD_ID_COLUMN)
  );
}

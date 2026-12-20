import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  PreconditionFailedException,
} from '@nestjs/common';
import type { TeamColor, TeamIcon } from '@guild/shared/enums';
import {
  GUEST_OCCUPANT_PREFIX,
  assertNever,
  numberedTeamLabel,
  occupantOf,
  parseSlotId,
} from '@guild/shared/lib';
import {
  formationWeekSchema,
  sessionFormationSchema,
  teamColorsSchema,
  teamSettingsStateSchema,
} from '@guild/shared/schemas';
import type {
  BattleSession,
  FormationWeek,
  GuildId,
  MatchFormation,
  SaveFormationInput,
  SaveTeamSettingsInput,
  SessionFormation,
  TeamColors,
  TeamNames,
  TeamSettingsState,
} from '@guild/shared/schemas';

import { Clock } from '../../common';
import { verifyResponse } from '../../config';
import {
  PrismaService,
  type PrismaTransactionClient,
} from '../../infrastructure/prisma/prisma.service';
import {
  BattleSessionsService,
  isSameWeek,
  isSessionLocked,
  parseWeekStart,
  weekEndOf,
} from '../battle-sessions/battle-sessions.public';
import { CharactersService } from '../characters/characters.public';
import { decodeMatch, encodeMatch } from './formation-grid';
import { GuestsService } from './guests.service';

/** Prisma error code for a foreign key violation (here, a slot pointing at a deleted member). */
const FOREIGN_KEY_VIOLATION = 'P2003';

/** A save based on a version someone else has already moved past. */
const FORMATION_STALE =
  'Đội hình ngày này vừa được lưu ở nơi khác (ADMIN khác, hoặc có người báo vắng). Tải bản mới nhất hoặc ghi đè.';

/** A Guild War formation sent with a Guest in it, by an old or broken client. */
const GUESTS_IN_GUILD_WAR =
  'Ngày bang chiến không xếp Khách được. Bỏ Khách khỏi đội hình rồi lưu lại.';

/** A team settings save based on a version someone else has already moved past. */
const TEAM_SETTINGS_STALE =
  'Tên, màu và biểu tượng đội vừa được ADMIN khác lưu. Tải bản mới nhất hoặc ghi đè.';

/** How many days old formations are kept. Past that they are purged. */
const RETENTION_DAYS = 56;

/** Milliseconds in a day. */
const DAY_MS = 24 * 60 * 60 * 1000;

/** A battle day's saved formation with the team names, as another module reads it. */
export interface SavedFormation {
  /** Matches in match 1 → match 2 order; empty when nothing was laid out */
  matches: MatchFormation[];
  /** Team number (as a decimal string) → name; teams still on their number are absent */
  teamNames: TeamNames;
}

/** The team a member was placed in for one match. */
export interface TeamPlacement {
  /** 1..TEAM_COUNT */
  teamNumber: number;
  /** The team's name today, or its default "Đội N" */
  teamName: string;
}

@Injectable()
export class TeamBuilderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly battleSessions: BattleSessionsService,
    private readonly characters: CharactersService,
    private readonly guests: GuestsService,
    private readonly clock: Clock,
  ) {}

  /**
   * List the weeks that still hold formation data, newest first.
   * Read-only - retention runs on the write path (`saveFormation`), not here.
   * @param guildId - The active Guild
   * @returns Weeks, newest first, the open week flagged isActive
   */
  async getWeeks(guildId: GuildId): Promise<FormationWeek[]> {
    const activeWeek = this.battleSessions.getActiveWeek();

    // Materialise first, read second: the open week needs its sessions to show up here.
    await this.battleSessions.ensureWeekMaterialized(guildId, activeWeek);

    const anchors = await this.battleSessions.listWeekAnchors(guildId);

    return anchors.map((anchor) =>
      verifyResponse(formationWeekSchema, {
        weekStart: anchor.toISOString(),
        weekEnd: weekEndOf(anchor).toISOString(),
        isActive: isSameWeek(anchor, activeWeek),
      } satisfies FormationWeek),
    );
  }

  /**
   * Delete formations older than RETENTION_DAYS.
   * Formations only - BattleSession and attendance belong to other modules.
   * The repo has no scheduler, so `saveFormation` calls this; it stays public so a cron or an ops
   * command can call it later without going through the write path.
   * @param now - Current moment
   * @returns Number of deleted records
   */
  async purgeExpiredFormations(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - RETENTION_DAYS * DAY_MS);

    const { count } = await this.prisma.formationMatch.deleteMany({
      where: { session: { weekStart: { lt: cutoff } } },
    });

    return count;
  }

  /**
   * Sessions of one week with their saved formations.
   * @param guildId - The active Guild
   * @param weekStart - ISO marker of the week to view. Omitted = the open week; a mid-week marker resolves to that week's Monday
   * @returns Battle days ordered by time, each with its matches' formations and a locked flag
   * @throws RangeError when `weekStart` is not a valid instant - the HTTP boundary blocks it in the DTO, so this only happens on in-process calls
   */
  async getFormations(
    guildId: GuildId,
    weekStart?: string,
  ): Promise<SessionFormation[]> {
    const now = this.clock.now();
    const target = parseWeekStart(weekStart, now);

    await this.battleSessions.ensureWeekMaterialized(guildId, target);

    const sessions = await this.battleSessions.readWeekSessions(
      guildId,
      target,
    );
    if (sessions.length === 0) return [];

    const ids = sessions.map((session) => session.id);
    // Version FIRST, then the data, one after the other: the two reads share no snapshot, so a save
    // landing between them must leave the client with an OLD version over NEWER data (its next save
    // is refused, 412) and never a new version over old data (its next save would overwrite silently).
    const versions = await this.loadFormationVersions(ids);
    const matchesBySession = await this.loadMatchesBySession(ids);

    return sessions.map((session) => {
      const version = versions.get(session.id);
      // The ids come from the same rows, so a gap means the day was deleted between the two reads.
      if (version === undefined) {
        throw new Error(
          `Không đọc được version đội hình của ngày ${session.id}.`,
        );
      }

      return verifyResponse(sessionFormationSchema, {
        sessionId: session.id,
        label: session.label,
        opponent: session.opponent,
        dateTime: session.dateTime.toISOString(),
        isGuildWar: session.isGuildWar,
        matchCount: session.matchCount,
        locked: isSessionLocked(session.dateTime, now),
        matches: matchesBySession.get(session.id) ?? [],
        version,
      } satisfies SessionFormation);
    });
  }

  /**
   * The saved formation of one battle day with the team names, for a reader that sends it somewhere
   * (the Team notices) rather than showing it for editing.
   *
   * No version and no week lookup: the caller already holds the day and only needs what was saved.
   *
   * @param guildId - The Guild the day belongs to, whose team names are read; the caller has
   *   already found the day in that Guild
   * @param sessionId - Id of the battle day
   * @returns The day's matches in match 1 → match 2 order, empty when nothing was laid out, and the
   *   team names (team number as a decimal string → name)
   */
  async getSavedFormation(
    guildId: GuildId,
    sessionId: string,
  ): Promise<SavedFormation> {
    const matchesBySession = await this.loadMatchesBySession([sessionId]);
    const { names } = await this.getTeamSettings(guildId);

    return { matches: matchesBySession.get(sessionId) ?? [], teamNames: names };
  }

  /**
   * The team a member was placed in for one match, under the name it shows today.
   * @param guildId - The Guild the day belongs to, whose team names are read; the caller has
   *   already found the day in that Guild
   * @param sessionId - Id of the battle day
   * @param matchIndex - 1-based match number
   * @param characterId - The member
   * @returns The team number and its name (the default "Đội N" when unnamed), or null when the
   *   member holds no slot in that match
   * @throws Error when the member's slot id is outside the grid - a broken row, not "not placed"
   */
  async teamOf(
    guildId: GuildId,
    sessionId: string,
    matchIndex: number,
    characterId: string,
  ): Promise<TeamPlacement | null> {
    const slot = await this.prisma.formationSlot.findFirst({
      where: { characterId, match: { sessionId, matchIndex } },
      select: { slotId: true },
    });

    if (!slot) return null;

    const coordinates = parseSlotId(slot.slotId);
    if (!coordinates) {
      throw new Error(
        `Slot id "${slot.slotId}" of member ${characterId} is outside the formation grid.`,
      );
    }

    const named = await this.prisma.teamName.findUnique({
      where: { guildId_team: { guildId, team: coordinates.team } },
    });

    return {
      teamNumber: coordinates.team,
      teamName: named?.name ?? numberedTeamLabel(coordinates.team),
    };
  }

  /**
   * Formation version of each battle day. Read here rather than added to `readWeekSessions` because
   * team-builder is the column's only reader and writer.
   * @param sessionIds - Ids of the battle days to read
   * @returns A map from sessionId to its formation version
   */
  private async loadFormationVersions(
    sessionIds: string[],
  ): Promise<Map<string, number>> {
    const rows = await this.prisma.battleSession.findMany({
      where: { id: { in: sessionIds } },
      select: { id: true, formationVersion: true },
    });

    return new Map(rows.map((row) => [row.id, row.formationVersion]));
  }

  /**
   * Read the saved formations of several battle days, grouped by sessionId.
   * @param sessionIds - Ids of the battle days to read
   * @returns A map from sessionId to formations in match 1 → match 2 order
   */
  private async loadMatchesBySession(
    sessionIds: string[],
  ): Promise<Map<string, MatchFormation[]>> {
    const matches = await this.prisma.formationMatch.findMany({
      where: { sessionId: { in: sessionIds } },
      orderBy: { matchIndex: 'asc' },
      include: { slots: true },
    });

    const grouped = new Map<string, MatchFormation[]>();

    for (const match of matches) {
      grouped.set(match.sessionId, [
        ...(grouped.get(match.sessionId) ?? []),
        decodeMatch(match.slots),
      ]);
    }

    return grouped;
  }

  /**
   * Overwrite the WHOLE day's formation. Idempotent - sending the same payload repeatedly gives the
   * same result. Delete-then-recreate rather than diffing slot by slot: ~120 rows at most, and it
   * makes "drop match 2" just a one-element array instead of a dedicated endpoint.
   * @param guildId - The active Guild; a battle day of another Guild reads as missing
   * @param sessionId - Id of the battle day whose formation is saved
   * @param input - Each match's formation and notes, in match 1 → match 2 order, plus the version the
   *   save is based on
   * @returns The battle day with the formation just written
   * @throws NotFoundException when no battle day of the active Guild carries that sessionId
   * @throws BadRequestException when a Guild War formation holds a Guest
   * @throws PreconditionFailedException when the stored version is no longer `input.version`
   * @throws ConflictException when the battle day is past its battle time, or when a member or a
   *   Guest is deleted mid-write and the foreign key breaks
   */
  async saveFormation(
    guildId: GuildId,
    sessionId: string,
    input: SaveFormationInput,
  ): Promise<SessionFormation> {
    const { matches } = input;
    const now = this.clock.now();
    const session = await this.battleSessions.findById(guildId, sessionId);
    if (!session) {
      throw new NotFoundException('Không tìm thấy ngày đánh.');
    }

    const dateTime = new Date(session.dateTime);
    if (isSessionLocked(dateTime, now)) {
      throw new ConflictException('Trận này đã đánh xong, không sửa được nữa.');
    }

    // The day decides how many matches are played; the payload only decides how many formations are
    // laid out for them. One formation for a two-match day is normal - both matches use it. More
    // formations than matches is not.
    if (matches.length > session.matchCount) {
      throw new ConflictException(
        `Ngày này chỉ đánh ${session.matchCount} trận, không xếp được nhiều đội hình hơn.`,
      );
    }

    // Checked before anything is written, so a refused save leaves the day and its version alone.
    if (session.isGuildWar && matches.some(hasGuest)) {
      throw new BadRequestException(GUESTS_IN_GUILD_WAR);
    }

    // Retention runs on the WRITE path, not the read path: data only grows when someone saves, and
    // `GET` must stay read-only. It runs BEFORE the transaction so a failing `deleteMany` cannot turn
    // a successful save into a 500. The two sets are disjoint - purge filters weeks older than 56
    // days, and here the session is certainly unplayed - so this order cannot delete what was just written.
    await this.purgeExpiredFormations(now);

    const savedMatches = await this.prisma
      .$transaction(async (tx) => {
        // The version check and the bump are one statement: a concurrent save holding the same
        // version waits on this row's lock, then sees the bumped value and matches nothing (READ
        // COMMITTED re-evaluates the WHERE). Throwing here rolls the transaction back before
        // anything is deleted.
        const { count } = await tx.battleSession.updateMany({
          where: { id: sessionId, formationVersion: input.version },
          data: { formationVersion: { increment: 1 } },
        });
        if (count === 0) throw new PreconditionFailedException(FORMATION_STALE);

        // Filter BEFORE writing: a character just removed from the guild but still in the draft would
        // break the whole insert on its foreign key. That slot's note is kept - a note describes the
        // position, not the person.
        // Only the active Guild's members count as known: a member of another Guild is dropped the
        // same way as a deleted one, so the answer never tells the two apart.
        // Read through `tx`, not the outer client: it narrows the window between the filter and the
        // insert to within one transaction. Under READ COMMITTED this is not an absolute guarantee -
        // a DELETE committing at just the wrong moment still breaks the foreign key - but reading
        // outside the transaction would widen that window to the whole request.
        // A Guest outside the Guild's list follows the same rule as a deleted member.
        const known: KnownOccupants = {
          memberIds: await this.characters.listIds(tx, guildId),
          guestIds: await this.guests.listIds(tx, guildId),
        };
        const cleaned: MatchFormation[] = matches.map((match) => ({
          slots: Object.fromEntries(
            Object.entries(match.slots).filter(([, occupantId]) =>
              isKnownOccupant(occupantId, known),
            ),
          ),
          notes: match.notes,
        }));

        await tx.formationMatch.deleteMany({ where: { sessionId } });

        for (const [index, match] of cleaned.entries()) {
          await tx.formationMatch.create({
            data: {
              sessionId,
              matchIndex: index + 1,
              slots: { create: encodeMatch(match) },
            },
          });
        }

        return cleaned;
      })
      .catch((error: unknown) => {
        // The filter above narrows the window but cannot close it: READ COMMITTED does not lock the
        // rows read, so a DELETE committing after `listIds` still breaks the insert's foreign key.
        // Turn it into a readable message instead of a 500 - the right move is to reload and save again.
        if (isForeignKeyViolation(error)) {
          throw new ConflictException(
            'Có thành viên hoặc khách vừa bị xoá khỏi bang, vui lòng tải lại trang rồi lưu lại.',
          );
        }

        throw error;
      });

    return verifyResponse(sessionFormationSchema, {
      sessionId: session.id,
      label: session.label,
      opponent: session.opponent,
      dateTime: session.dateTime,
      isGuildWar: session.isGuildWar,
      matchCount: session.matchCount,
      locked: isSessionLocked(dateTime, now),
      matches: savedMatches,
      version: input.version + 1,
    } satisfies SessionFormation);
  }

  /**
   * Take a character out of every slot of one battle day's formations.
   * Called when the member answers "Không": a formation must never keep someone who has said they
   * are not coming. A slot carrying a note keeps the note and only loses its occupant - a note
   * describes the position, not the person, the same rule `saveFormation` follows when it filters
   * out deleted members.
   * A day already played is left alone: its formation is the record of what happened, and
   * `saveFormation` refuses to edit it too.
   * Takes the session rather than its id because the only caller has just read it, and this runs
   * inside a Discord button press that has three seconds to answer.
   *
   * Writes through the client it is given, the way `CharactersService.listIds` reads through one.
   * The caller owns the transaction because the caller owns the invariant: recording "Không" and
   * emptying the day's cells have to land or fail together, and only the caller knows what else
   * belongs in that unit.
   *
   * @param session - The battle day to clear the character from
   * @param characterId - The character to take out
   * @param client - Prisma client to write through; must be inside a transaction
   * @returns Number of slots the character was taken out of; 0 when the day is already played
   */
  async releaseCharacterFromSession(
    session: Pick<BattleSession, 'id' | 'dateTime'>,
    characterId: string,
    client: PrismaTransactionClient,
  ): Promise<number> {
    const now = this.clock.now();
    if (isSessionLocked(new Date(session.dateTime), now)) return 0;

    // Lock the day row BEFORE touching its slots. `saveFormation` locks the day row first (its version
    // bump) and then cascades into the slots; taking the slots first here and the day row last would
    // be the opposite order, and the two transactions could deadlock.
    await client.$queryRaw`SELECT 1 FROM "BattleSession" WHERE "id" = ${session.id} FOR NO KEY UPDATE`;

    const occupied = { characterId, match: { sessionId: session.id } };

    // Delete first: afterwards `occupied` matches only the noted slots. Both statements run on the
    // caller's transaction, so no read can see the character gone from the noted slots but still
    // sitting in the note-less ones.
    // A note-less slot holds nothing once its occupant leaves, and such a slot has no row.
    const deleted = await client.formationSlot.deleteMany({
      where: { ...occupied, note: null },
    });
    const cleared = await client.formationSlot.updateMany({
      where: occupied,
      data: { characterId: null },
    });

    const released = deleted.count + cleared.count;
    // A stale draft saved after this would put the member back - the bump makes that save a conflict.
    if (released > 0) {
      await client.battleSession.update({
        where: { id: session.id },
        data: { formationVersion: { increment: 1 } },
      });
    }

    return released;
  }

  /**
   * The active Guild's team names, colours and icons shown on the formation grid's column headers,
   * with the version they are at. One bundle per Guild, not one per week or per battle day.
   * @param guildId - The Guild whose settings are read
   * @returns Team number (as a decimal string) → name / colour / icon, teams still on their number,
   *   default colour or colour dot are absent
   * @throws Error when the Guild's TeamNameVersion row is missing - a broken database, never recreated
   */
  async getTeamSettings(guildId: GuildId): Promise<TeamSettingsState> {
    const inGuild = { where: { guildId }, orderBy: { team: 'asc' as const } };
    // Version first, sequentially - same reasoning as `getFormations`.
    const versionRow = await this.prisma.teamNameVersion.findUniqueOrThrow({
      where: { guildId },
    });
    const nameRows = await this.prisma.teamName.findMany(inGuild);
    const colorRows = await this.prisma.teamColorChoice.findMany(inGuild);
    const iconRows = await this.prisma.teamIconChoice.findMany(inGuild);

    return verifyResponse(teamSettingsStateSchema, {
      names: Object.fromEntries(
        nameRows.map((row) => [String(row.team), row.name]),
      ),
      // The Prisma enum is a string union; verifyResponse is what proves it is a shared TeamColor.
      colors: Object.fromEntries(
        colorRows.map((row) => [String(row.team), row.color as TeamColor]),
      ),
      icons: Object.fromEntries(
        iconRows.map((row) => [String(row.team), row.icon as TeamIcon]),
      ),
      version: versionRow.version,
    } satisfies TeamSettingsState);
  }

  /**
   * Only the active Guild's team colours - what the tactics map needs to ring a "Đội N" token. Kept
   * apart from `getTeamSettings` so a reader without the team builder Capability never receives the
   * names.
   * @param guildId - The Guild whose colours are read
   * @returns Team number (as a decimal string) → colour; a team on its default colour is absent
   */
  async getTeamColors(guildId: GuildId): Promise<TeamColors> {
    const colorRows = await this.prisma.teamColorChoice.findMany({
      where: { guildId },
      orderBy: { team: 'asc' },
    });

    return verifyResponse(
      teamColorsSchema,
      Object.fromEntries(
        colorRows.map((row) => [String(row.team), row.color as TeamColor]),
      ),
    );
  }

  /**
   * Overwrite the WHOLE team settings bundle of the active Guild. Delete-then-recreate for the same
   * reason `saveFormation` does it: ten rows at most per table, and clearing a name, colour or icon
   * back to its default becomes a missing key rather than a dedicated endpoint. The other Guild's
   * rows and version are never touched.
   * Not guarded by a session lock - the settings are configuration and belong to no battle day, so
   * a played battle never freezes them.
   * @param guildId - The Guild whose settings are saved
   * @param input - Team number (as a decimal string) → name / colour / icon, plus the version the save is
   *   based on
   * @returns The bundle just written, at its new version
   * @throws PreconditionFailedException when the Guild's stored version is no longer `input.version`
   */
  async saveTeamSettings(
    guildId: GuildId,
    input: SaveTeamSettingsInput,
  ): Promise<TeamSettingsState> {
    const nameRows = Object.entries(input.names).map(([team, name]) => ({
      guildId,
      team: Number(team),
      name,
    }));
    const colorRows = Object.entries(input.colors).map(([team, color]) => ({
      guildId,
      team: Number(team),
      color,
    }));
    const iconRows = Object.entries(input.icons).map(([team, icon]) => ({
      guildId,
      team: Number(team),
      icon,
    }));
    const inGuild = { where: { guildId } };

    await this.prisma.$transaction(async (tx) => {
      // Same single-statement check-and-bump as `saveFormation`: one bump covers all three tables.
      const { count } = await tx.teamNameVersion.updateMany({
        where: { guildId, version: input.version },
        data: { version: { increment: 1 } },
      });
      if (count === 0) {
        // Zero rows is either a stale version or a missing row; only the second is a broken database
        // that must surface as a 500 rather than send every admin to a conflict dialog.
        await tx.teamNameVersion.findUniqueOrThrow({ where: { guildId } });
        throw new PreconditionFailedException(TEAM_SETTINGS_STALE);
      }

      await tx.teamName.deleteMany(inGuild);
      if (nameRows.length > 0) await tx.teamName.createMany({ data: nameRows });
      await tx.teamColorChoice.deleteMany(inGuild);
      if (colorRows.length > 0) {
        await tx.teamColorChoice.createMany({ data: colorRows });
      }
      await tx.teamIconChoice.deleteMany(inGuild);
      if (iconRows.length > 0) {
        await tx.teamIconChoice.createMany({ data: iconRows });
      }
    });

    return verifyResponse(teamSettingsStateSchema, {
      names: input.names,
      colors: input.colors,
      icons: input.icons,
      version: input.version + 1,
    } satisfies TeamSettingsState);
  }
}

/** The occupants a save may keep: the active Guild's members and Guests. */
interface KnownOccupants {
  memberIds: Set<string>;
  guestIds: Set<string>;
}

/**
 * Whether a match places any Guest.
 * @param match - One match of the payload
 * @returns true when some occupant id carries the Guest prefix
 */
function hasGuest(match: MatchFormation): boolean {
  return Object.values(match.slots).some((occupantId) =>
    occupantId.startsWith(GUEST_OCCUPANT_PREFIX),
  );
}

/**
 * Whether a save keeps this occupant.
 * @param occupantId - A value of the payload's `slots`
 * @param known - The active Guild's members and Guests
 * @returns true for a member or a Guest of the active Guild
 */
function isKnownOccupant(occupantId: string, known: KnownOccupants): boolean {
  // `guest:` with no id names nobody, so it drops like an unknown Guest.
  if (occupantId === GUEST_OCCUPANT_PREFIX) return false;

  const occupant = occupantOf(occupantId);
  switch (occupant.kind) {
    case 'member':
      return known.memberIds.has(occupant.characterId);
    case 'guest':
      return known.guestIds.has(occupant.guestId);
    default:
      return assertNever(occupant);
  }
}

/**
 * Whether this error is a Prisma foreign key violation.
 * @param error - The caught error
 * @returns true for P2003
 */
function isForeignKeyViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === FOREIGN_KEY_VIOLATION
  );
}

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { GuildClass } from '@guild/shared/enums';
import { GUESTS_PER_GUILD_MAX, guestSchema } from '@guild/shared/schemas';
import type {
  CreateGuestInput,
  Guest,
  GuildId,
  UpdateGuestInput,
} from '@guild/shared/schemas';

import { verifyResponse } from '../../config';
import { isRecordNotFound } from '../../infrastructure/prisma/is-record-not-found';
import { isUniqueViolation } from '../../infrastructure/prisma/is-unique-violation';
import {
  PrismaService,
  type PrismaTransactionClient,
} from '../../infrastructure/prisma/prisma.service';

/** Keys the per-Guild advisory lock that serialises Guest creation. */
const GUEST_LOCK_PREFIX = 'guest-create:';

const GUEST_NOT_FOUND = 'Không tìm thấy khách.';

const GUEST_NAME_TAKEN = 'Bang đã có khách trùng tên này.';

const GUEST_LIMIT_REACHED = `Bang đã có đủ ${GUESTS_PER_GUILD_MAX} khách. Xoá bớt khách cũ trước khi thêm.`;

/** The columns a Guest is answered from. */
interface GuestRow {
  id: string;
  name: string;
  guildClass: string;
}

/**
 * The key that makes two names the same Guest: trimmed and lower-cased.
 * @param name - The name as typed (already trimmed by the request schema)
 * @returns The value stored in `Guest.nameKey`
 */
function nameKeyOf(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * The response shape of one Guest row.
 * @param row - The row as read
 * @returns The Guest, verified against the shared schema
 */
function toGuest(row: GuestRow): Guest {
  return verifyResponse(guestSchema, {
    id: row.id,
    name: row.name,
    guildClass: row.guildClass as GuildClass,
  } satisfies Guest);
}

/** Columns selected for every Guest answer. */
const GUEST_SELECT = { id: true, name: true, guildClass: true } as const;

/**
 * The active Guild's list of Guests: non-members a team builder places on scrim formations. Every
 * query is scoped to the Guild, so a Guest of another Guild reads as missing.
 */
@Injectable()
export class GuestsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Every Guest of the Guild.
   * @param guildId - The active Guild
   * @returns Guests ordered by name
   */
  async list(guildId: GuildId): Promise<Guest[]> {
    const rows = await this.prisma.guest.findMany({
      where: { guildId },
      select: GUEST_SELECT,
      orderBy: { nameKey: 'asc' },
    });

    return rows.map(toGuest);
  }

  /**
   * Add a Guest to the Guild's list.
   * @param guildId - The active Guild
   * @param input - Name and class
   * @returns The created Guest
   * @throws ConflictException when the name is taken or the list is full
   */
  async create(guildId: GuildId, input: CreateGuestInput): Promise<Guest> {
    try {
      // The count and the insert must not interleave, or two adds at 49 Guests both pass the cap.
      return await this.prisma.$transaction(async (tx) => {
        const lockKey = `${GUEST_LOCK_PREFIX}${guildId}`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

        const count = await tx.guest.count({ where: { guildId } });
        if (count >= GUESTS_PER_GUILD_MAX)
          throw new ConflictException(GUEST_LIMIT_REACHED);

        const row = await tx.guest.create({
          data: {
            guildId,
            name: input.name,
            nameKey: nameKeyOf(input.name),
            guildClass: input.guildClass,
          },
          select: GUEST_SELECT,
        });

        return toGuest(row);
      });
    } catch (error) {
      // `(guildId, nameKey)` is the only unique key besides the generated id.
      if (isUniqueViolation(error))
        throw new ConflictException(GUEST_NAME_TAKEN);

      throw error;
    }
  }

  /**
   * Rename a Guest, change their class, or both.
   * @param guildId - The active Guild
   * @param id - Guest id
   * @param input - The fields to change
   * @returns The Guest after the change
   * @throws NotFoundException when the Guild has no such Guest
   * @throws ConflictException when the new name is taken
   */
  async update(
    guildId: GuildId,
    id: string,
    input: UpdateGuestInput,
  ): Promise<Guest> {
    await this.findOrThrow(guildId, id);

    const nameFields =
      input.name === undefined
        ? {}
        : { name: input.name, nameKey: nameKeyOf(input.name) };

    try {
      const row = await this.prisma.guest.update({
        where: { id },
        data: { ...nameFields, guildClass: input.guildClass },
        select: GUEST_SELECT,
      });

      return toGuest(row);
    } catch (error) {
      // Deleted between the lookup above and this write.
      if (isRecordNotFound(error)) throw new NotFoundException(GUEST_NOT_FOUND);
      if (isUniqueViolation(error))
        throw new ConflictException(GUEST_NAME_TAKEN);

      throw error;
    }
  }

  /**
   * Ids of every Guest of one Guild.
   * Takes a client so a caller inside a transaction reads through that same client, the way
   * `CharactersService.listIds` does.
   * @param client - Prisma client to read through; `PrismaService` outside a transaction, `tx` inside
   * @param guildId - The Guild whose Guests are read
   * @returns The set of Guest ids
   */
  async listIds(
    client: PrismaTransactionClient,
    guildId: GuildId,
  ): Promise<Set<string>> {
    const rows = await client.guest.findMany({
      where: { guildId },
      select: { id: true },
    });

    return new Set(rows.map((row) => row.id));
  }

  /**
   * Delete a Guest from the Guild's list, played days included: their formation slots keep their
   * notes, the same rule as deleting a Member (`CharactersService.remove`). `FormationSlot.guestId`
   * is `SetNull`, so the slots carrying a note only lose their occupant; the note-less ones would
   * then hold nothing, and `schema.prisma` says such a slot has no row, so they are deleted first,
   * in the same transaction. No `formationVersion` moves: an open draft still saves, and the deleted
   * Guest drops out of it then.
   * @param guildId - The active Guild
   * @param id - Guest id
   * @throws NotFoundException when the Guild has no such Guest
   */
  async remove(guildId: GuildId, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Scope the slot delete through the Guest's Guild so an id of another Guild touches nothing.
      await tx.formationSlot.deleteMany({
        where: { guestId: id, note: null, guest: { guildId } },
      });

      const { count } = await tx.guest.deleteMany({ where: { id, guildId } });
      if (count === 0) throw new NotFoundException(GUEST_NOT_FOUND);
    });
  }

  /**
   * Make sure the Guild has this Guest.
   * @param guildId - The active Guild
   * @param id - Guest id
   * @throws NotFoundException when it does not
   */
  private async findOrThrow(guildId: GuildId, id: string): Promise<void> {
    const found = await this.prisma.guest.findFirst({
      where: { id, guildId },
      select: { id: true },
    });
    if (!found) throw new NotFoundException(GUEST_NOT_FOUND);
  }
}

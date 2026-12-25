import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  bondPairSchema,
  ownBondSchema,
  type BondChange,
  type BondListChange,
  type BondPair,
  type GuildId,
  type OwnBond,
} from '@guild/shared/schemas';

import type { RequestActor } from '../../common';
import { verifyResponse } from '../../config';
import {
  PrismaService,
  type PrismaTransactionClient,
} from '../../infrastructure/prisma/prisma.service';
import {
  CharactersService,
  toCharacter,
  type CharacterRow,
  type GuildMemberRow,
} from '../characters/characters.public';

const CHARACTER_NOT_FOUND = 'Không tìm thấy thành viên.';
const BOND_WITH_SELF = 'Không khai Nhất Tuyến Khiên với chính mình được.';
const ADD_AND_REMOVE =
  'Một người không thể vừa được thêm vừa bị gỡ trong một lần lưu.';

/** Receives the names before and after a save, for the audit entry of the request. */
export type ReportBondChange = (change: BondListChange) => void;

/** The two ids of a Bond, in the one order the table accepts. */
type BondKey = { characterAId: string; characterBId: string };

/**
 * Bonds ("Nhất Tuyến Khiên") between members of one Guild. A Bond has no direction: it is one row per
 * pair, so either member sees it and either may remove it. Adding and removing are separate on
 * purpose, with no "replace the whole list": the other member may have declared one meanwhile.
 */
@Injectable()
export class BondsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly characters: CharactersService,
  ) {}

  /**
   * The caller's Bonds, whoever declared them.
   * @param actor - JWT payload of the caller
   * @returns The members on the other side, ordered by name
   * @throws NotFoundException when the caller has no character (rescue admin)
   */
  async listOwn(actor: RequestActor): Promise<OwnBond[]> {
    return this.listFor(await this.requireCharacter(actor));
  }

  /**
   * Declare Bonds between the caller and other members, all or none. One already there is kept.
   * @param actor - JWT payload of the caller
   * @param characterIds - The other members
   * @returns The caller's Bonds after the change
   * @throws BadRequestException when the caller is among them
   * @throws NotFoundException when the caller has no character, or one of them is not in the
   * caller's Guild
   */
  async add(actor: RequestActor, characterIds: string[]): Promise<OwnBond[]> {
    const own = await this.requireCharacter(actor);
    this.ensurePartners(own, characterIds, await this.guildIdsOf(own));
    await this.createBonds(own.id, characterIds);

    return this.listFor(own);
  }

  /**
   * Remove Bonds between the caller and other members, for both sides. One not there is ignored.
   * @param actor - JWT payload of the caller
   * @param characterIds - The other members
   * @returns The caller's Bonds after the change
   * @throws NotFoundException when the caller has no character (rescue admin)
   */
  async remove(
    actor: RequestActor,
    characterIds: string[],
  ): Promise<OwnBond[]> {
    const own = await this.requireCharacter(actor);
    await this.deleteBonds(own.id, characterIds);

    return this.listFor(own);
  }

  /**
   * The Bonds of a member the caller may edit.
   * @param guildId - The active Guild
   * @param characterId - The member
   * @param actor - JWT payload of the caller
   * @returns The members on the other side, ordered by name
   * @throws NotFoundException when the member is not in the active Guild
   * @throws ForbiddenException when the caller may not edit the member's row
   */
  async listForMember(
    guildId: GuildId,
    characterId: string,
    actor: RequestActor,
  ): Promise<OwnBond[]> {
    return this.listFor(
      await this.characters.requireEditable(guildId, characterId, actor),
    );
  }

  /**
   * Add and remove Bonds of a member the caller may edit, all or nothing. The edit rule covers that
   * member only: the other side is anyone else in their Guild.
   * @param guildId - The active Guild
   * @param characterId - The member
   * @param change - Who to add and who to remove
   * @param actor - JWT payload of the caller
   * @param onChange - Receives the names before and after, once the save is committed
   * @returns The member's Bonds after the change
   * @throws NotFoundException when the member, or one to add, is not in the active Guild
   * @throws ForbiddenException when the caller may not edit the member's row
   * @throws BadRequestException when the member is among those added, or an id is in both lists
   */
  async change(
    guildId: GuildId,
    characterId: string,
    { add, remove }: BondChange,
    actor: RequestActor,
    onChange?: ReportBondChange,
  ): Promise<OwnBond[]> {
    const member = await this.characters.requireEditable(
      guildId,
      characterId,
      actor,
    );
    if (add.some((id) => remove.includes(id))) {
      throw new BadRequestException(ADD_AND_REMOVE);
    }
    const guildIds = await this.guildIdsOf(member);
    this.ensurePartners(member, add, guildIds);
    // A Bond across Guilds is hidden, not gone: a manager must not delete what no screen shows.
    const removable = remove.filter((id) => guildIds.has(id));

    const { before, after } = await this.prisma.$transaction(async (tx) => {
      const before = await this.listFor(member, tx);
      await this.deleteBonds(member.id, removable, tx);
      await this.createBonds(member.id, add, tx);

      return { before, after: await this.listFor(member, tx) };
    });
    onChange?.({ before: namesOf(before), after: namesOf(after) });

    return after;
  }

  /**
   * Every Bond of one Guild, for the team builder.
   * @param guildId - The Guild
   * @returns The pairs whose two members are both in that Guild now
   */
  async listPairs(guildId: GuildId): Promise<BondPair[]> {
    const rows = await this.prisma.bond.findMany({
      where: { characterA: { guildId }, characterB: { guildId } },
    });

    return rows.map(({ characterAId, characterBId }) =>
      verifyResponse(bondPairSchema, {
        characterIds: [characterAId, characterBId],
      } satisfies BondPair),
    );
  }

  /**
   * One member's Bonds with members of the Guild they are in now.
   * @param own - The member
   * @param client - The transaction to read in, if any
   * @returns The members on the other side, ordered by name
   */
  private async listFor(
    own: GuildMemberRow,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<OwnBond[]> {
    const { id, guildId } = own;
    const rows = await client.bond.findMany({
      where: {
        OR: [
          { characterAId: id, characterB: { guildId } },
          { characterBId: id, characterA: { guildId } },
        ],
      },
      include: { characterA: true, characterB: true },
    });

    return rows
      .map((row) =>
        toOwnBond(row.characterAId === id ? row.characterB : row.characterA),
      )
      .sort((left, right) => left.name.localeCompare(right.name, 'vi'));
  }

  /**
   * The ids a member can be bonded with, the member's own among them.
   * @param member - The member
   * @returns Everyone in the member's Guild
   */
  private guildIdsOf(member: GuildMemberRow) {
    return this.characters.listIds(this.prisma, member.guildId);
  }

  /**
   * Assert that each of these can be bonded with the member.
   * @param member - The member
   * @param characterIds - The other side
   * @param guildIds - Everyone in the member's Guild
   * @throws BadRequestException when the member is among them
   * @throws NotFoundException when one of them is not in the member's Guild
   */
  private ensurePartners(
    member: GuildMemberRow,
    characterIds: string[],
    guildIds: { has(id: string): boolean },
  ): void {
    if (characterIds.includes(member.id)) {
      throw new BadRequestException(BOND_WITH_SELF);
    }

    if (characterIds.some((id) => !guildIds.has(id))) {
      throw new NotFoundException(CHARACTER_NOT_FOUND);
    }
  }

  /**
   * The write that declares Bonds.
   * @param memberId - One side of every pair
   * @param characterIds - The other sides
   * @param client - The transaction to write in, if any
   * @returns The pending Prisma write
   */
  private createBonds(
    memberId: string,
    characterIds: string[],
    client: PrismaTransactionClient = this.prisma,
  ) {
    return client.bond.createMany({
      data: characterIds.map((id) => bondKey(memberId, id)),
      skipDuplicates: true,
    });
  }

  /**
   * The write that removes Bonds.
   * @param memberId - One side of every pair
   * @param characterIds - The other sides
   * @param client - The transaction to write in, if any
   * @returns The pending Prisma write
   */
  private deleteBonds(
    memberId: string,
    characterIds: string[],
    client: PrismaTransactionClient = this.prisma,
  ) {
    return client.bond.deleteMany({
      where: { OR: characterIds.map((id) => bondKey(memberId, id)) },
    });
  }

  /**
   * The character bound to the caller.
   * @param actor - JWT payload of the caller
   * @returns The member row
   * @throws NotFoundException when the caller has no character (rescue admin)
   */
  private async requireCharacter(actor: RequestActor): Promise<GuildMemberRow> {
    const member = await this.characters.findByDiscordId(actor.sub);
    if (!member) throw new NotFoundException(CHARACTER_NOT_FOUND);

    return member;
  }
}

/**
 * The names on the other side of some Bonds, in the order given.
 * @param bonds - The Bonds
 * @returns Their names
 */
function namesOf(bonds: OwnBond[]): string[] {
  return bonds.map((bond) => bond.name);
}

/**
 * Put a pair's ids in the order the table's CHECK holds.
 * @param first - One member id
 * @param second - The other member id
 * @returns The pair's key
 */
function bondKey(first: string, second: string): BondKey {
  return first < second
    ? { characterAId: first, characterBId: second }
    : { characterAId: second, characterBId: first };
}

/**
 * Turn the member on the other side of a Bond into the object returned to the client.
 * @param partner - Row read from Prisma
 * @returns The contract-shaped Bond
 */
function toOwnBond(partner: CharacterRow): OwnBond {
  const { id, name, guildClass } = toCharacter(partner);

  return verifyResponse(ownBondSchema, {
    characterId: id,
    name,
    guildClass,
  } satisfies OwnBond);
}

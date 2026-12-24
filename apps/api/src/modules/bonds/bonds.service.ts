import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  bondPairSchema,
  ownBondSchema,
  type BondPair,
  type GuildId,
  type OwnBond,
} from '@guild/shared/schemas';

import type { RequestActor } from '../../common';
import { verifyResponse } from '../../config';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  CharactersService,
  toCharacter,
  type CharacterRow,
  type GuildMemberRow,
} from '../characters/characters.public';

const CHARACTER_NOT_FOUND = 'Không tìm thấy thành viên.';
const BOND_WITH_SELF = 'Không khai Nhất Tuyến Khiên với chính mình được.';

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
    if (characterIds.includes(own.id)) {
      throw new BadRequestException(BOND_WITH_SELF);
    }

    const guildIds = await this.characters.listIds(this.prisma, own.guildId);
    if (characterIds.some((id) => !guildIds.has(id))) {
      throw new NotFoundException(CHARACTER_NOT_FOUND);
    }

    await this.prisma.bond.createMany({
      data: characterIds.map((id) => bondKey(own.id, id)),
      skipDuplicates: true,
    });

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

    await this.prisma.bond.deleteMany({
      where: { OR: characterIds.map((id) => bondKey(own.id, id)) },
    });

    return this.listFor(own);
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
   * @returns The members on the other side, ordered by name
   */
  private async listFor(own: GuildMemberRow): Promise<OwnBond[]> {
    const { id, guildId } = own;
    const rows = await this.prisma.bond.findMany({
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

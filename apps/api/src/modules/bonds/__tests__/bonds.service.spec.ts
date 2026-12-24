import { BadRequestException, NotFoundException } from '@nestjs/common';
import { GuildClass, GuildRole } from '@guild/shared/enums';

import { TOKEN_TYPE, type RequestActor } from '../../../common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { CharactersService } from '../../characters/characters.public';
import { BondsService } from '../bonds.service';

const GUILD = 'giang-ho';
const OTHER_GUILD = 'lon-ton';

type Member = {
  id: string;
  name: string;
  guildClass: GuildClass;
  guildId: string;
  discordId: string;
};
type Pair = { characterAId: string; characterBId: string };
type PairWhere = Partial<Pair> & {
  characterA?: { guildId: string };
  characterB?: { guildId: string };
};

/** A caller signed in as this member. */
function actorOf(id: string): RequestActor {
  return {
    sub: `discord-${id}`,
    role: GuildRole.MEMBER,
    type: TOKEN_TYPE.access,
    capabilities: [],
    grantedCommands: [],
  };
}

/** A member row, Discord identity included, as Prisma hands it back. */
function memberOf(id: string, name: string, guildId = GUILD): Member {
  return {
    id,
    name,
    guildClass: GuildClass.CUU_LINH,
    guildId,
    discordId: `discord-${id}`,
  };
}

const A = actorOf('a');
const B = actorOf('b');
const BOND_WITH_A = {
  characterId: 'a',
  name: 'An',
  guildClass: GuildClass.CUU_LINH,
};
const BOND_WITH_B = {
  characterId: 'b',
  name: 'Bình',
  guildClass: GuildClass.CUU_LINH,
};

describe('BondsService', () => {
  let members: Member[];
  let pairs: Pair[];
  let service: BondsService;

  const memberById = (id: string) =>
    members.find((member) => member.id === id) as Member;

  /** Whether a stored pair passes one branch of the `OR` the service sends. */
  function matches(pair: Pair, where: PairWhere): boolean {
    const a = memberById(pair.characterAId);
    const b = memberById(pair.characterBId);

    return (
      (where.characterAId ?? a.id) === a.id &&
      (where.characterBId ?? b.id) === b.id &&
      (where.characterA?.guildId ?? a.guildId) === a.guildId &&
      (where.characterB?.guildId ?? b.guildId) === b.guildId
    );
  }

  /** Move a member to another Guild. */
  function move(id: string, guildId: string) {
    members = members.map((member) =>
      member.id === id ? { ...member, guildId } : member,
    );
  }

  beforeEach(() => {
    members = [
      memberOf('a', 'An'),
      memberOf('b', 'Bình'),
      memberOf('c', 'Cường'),
      memberOf('x', 'Xuân', OTHER_GUILD),
    ];
    pairs = [];

    const bond = {
      findMany: ({ where }: { where: PairWhere & { OR?: PairWhere[] } }) =>
        Promise.resolve(
          pairs
            .filter((pair) =>
              (where.OR ?? [where]).some((branch) => matches(pair, branch)),
            )
            .map((pair) => ({
              ...pair,
              characterA: memberById(pair.characterAId),
              characterB: memberById(pair.characterBId),
            })),
        ),
      createMany: ({ data }: { data: Pair[] }) => {
        for (const row of data) {
          // The table's CHECK and its primary key with `skipDuplicates`.
          if (row.characterAId >= row.characterBId) {
            throw new Error('Bond_character_order');
          }
          if (!pairs.some((pair) => matches(pair, row))) pairs.push(row);
        }

        return Promise.resolve({ count: data.length });
      },
      deleteMany: ({ where }: { where: { OR: PairWhere[] } }) => {
        pairs = pairs.filter(
          (pair) => !where.OR.some((branch) => matches(pair, branch)),
        );

        return Promise.resolve({ count: 0 });
      },
    };
    const characters = {
      findByDiscordId: (discordId: string) =>
        Promise.resolve(
          members.find((member) => member.discordId === discordId) ?? null,
        ),
      listIds: (_client: unknown, guildId: string) =>
        Promise.resolve(
          new Set(
            members
              .filter((member) => member.guildId === guildId)
              .map((member) => member.id),
          ),
        ),
    };
    service = new BondsService(
      { bond } as unknown as PrismaService,
      characters as unknown as CharactersService,
    );
  });

  it('shows a Bond to both members once either declares it', async () => {
    await expect(service.add(A, ['b'])).resolves.toEqual([BOND_WITH_B]);

    await expect(service.listOwn(B)).resolves.toEqual([BOND_WITH_A]);
  });

  it('keeps one pair when declared again, from either side', async () => {
    await service.add(B, ['a']);
    await service.add(B, ['a']);
    await service.add(A, ['b']);

    expect(pairs).toHaveLength(1);
    await expect(service.listOwn(A)).resolves.toEqual([BOND_WITH_B]);
  });

  it('lists several Bonds by name, whichever side of the pair they are on', async () => {
    await service.add(B, ['c', 'a']);

    const names = (await service.listOwn(B)).map((bond) => bond.name);
    expect(names).toEqual(['An', 'Cường']);
  });

  it('lets the member who did not declare it remove it for both', async () => {
    await service.add(A, ['b', 'c']);

    await expect(service.remove(B, ['a'])).resolves.toEqual([]);

    const names = (await service.listOwn(A)).map((bond) => bond.name);
    expect(names).toEqual(['Cường']);
  });

  it('succeeds without a change when removing a Bond that is not there', async () => {
    await service.add(A, ['b']);

    await expect(service.remove(A, ['c'])).resolves.toEqual([BOND_WITH_B]);
  });

  it('refuses a Bond with oneself and saves nothing', async () => {
    await expect(service.add(A, ['b', 'a'])).rejects.toThrow(
      BadRequestException,
    );
    expect(pairs).toEqual([]);
  });

  it.each([
    ['of another Guild', 'x'],
    ['who does not exist', 'nobody'],
  ])('refuses a member %s and saves nothing', async (_case, id) => {
    await expect(service.add(A, ['b', id])).rejects.toThrow(NotFoundException);
    expect(pairs).toEqual([]);
  });

  it('hides the Bond from both while one is in another Guild, and shows it again after', async () => {
    await service.add(A, ['b']);

    move('b', OTHER_GUILD);
    await expect(service.listOwn(A)).resolves.toEqual([]);
    await expect(service.listOwn(B)).resolves.toEqual([]);

    move('b', GUILD);
    await expect(service.listOwn(A)).resolves.toEqual([BOND_WITH_B]);
    await expect(service.listOwn(B)).resolves.toEqual([BOND_WITH_A]);
  });

  it('lists the pairs of one Guild only, both members in it', async () => {
    await service.add(A, ['b', 'c']);
    pairs.push({ characterAId: 'a', characterBId: 'x' });
    move('c', OTHER_GUILD);

    await expect(service.listPairs(GUILD)).resolves.toEqual([
      { characterIds: ['a', 'b'] },
    ]);
    await expect(service.listPairs(OTHER_GUILD)).resolves.toEqual([]);
  });

  it('refuses a caller without a character', async () => {
    const stranger = actorOf('rescue-admin');

    await expect(service.listOwn(stranger)).rejects.toThrow(NotFoundException);
    await expect(service.add(stranger, ['a'])).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.remove(stranger, ['a'])).rejects.toThrow(
      NotFoundException,
    );
  });
});

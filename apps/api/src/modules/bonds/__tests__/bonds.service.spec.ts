import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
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
  role: GuildRole;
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
function memberOf(
  id: string,
  name: string,
  guildId = GUILD,
  role: GuildRole = GuildRole.MEMBER,
): Member {
  return {
    id,
    name,
    guildClass: GuildClass.CUU_LINH,
    guildId,
    discordId: `discord-${id}`,
    role,
  };
}

/** A manager editing somebody else's row, in the given role. */
function editorOf(role: GuildRole): RequestActor {
  return { ...actorOf('editor'), role };
}

const ADMIN = editorOf(GuildRole.ADMIN);
const LEADER = editorOf(GuildRole.GUILD_LEADER);
const MANAGER = editorOf(GuildRole.MANAGER);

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
  /** The reads made outside a transaction, and inside one. */
  let reads: jest.Mock;
  let transactionReads: jest.Mock;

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
    const character = {
      findUnique: ({
        where,
      }: {
        where: { id?: string; discordId?: string; guildId?: string };
      }) =>
        Promise.resolve(
          members.find(
            (member) =>
              (where.id ?? member.id) === member.id &&
              (where.discordId ?? member.discordId) === member.discordId &&
              (where.guildId ?? member.guildId) === member.guildId,
          ) ?? null,
        ),
      findMany: ({ where }: { where: { guildId: string } }) =>
        Promise.resolve(
          members.filter((member) => member.guildId === where.guildId),
        ),
    };
    reads = jest.fn(bond.findMany);
    transactionReads = jest.fn(bond.findMany);
    const prisma = {
      bond: { ...bond, findMany: reads },
      character,
      $transaction: (work: (tx: unknown) => Promise<unknown>) =>
        work({ bond: { ...bond, findMany: transactionReads } }),
    } as unknown as PrismaService;
    // The real member service, so the edit rule under test is the one "Sửa thành viên" applies.
    const characters = new CharactersService(
      prisma,
      {} as never,
      {} as never,
      {} as never,
    );
    service = new BondsService(prisma, characters);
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

  describe('declaring for another member', () => {
    beforeEach(() => {
      members.push(
        memberOf('admin', 'Ánh', GUILD, GuildRole.ADMIN),
        memberOf('leader', 'Dũng', GUILD, GuildRole.GUILD_LEADER),
        memberOf('manager', 'Giang', GUILD, GuildRole.MANAGER),
      );
    });

    const change = (add: string[] = [], remove: string[] = []) => ({
      add,
      remove,
    });

    it.each([
      ['Admin', ADMIN, ['a', 'manager', 'leader', 'admin']],
      ['Đương Gia', LEADER, ['a', 'manager']],
      ['Quản lý', MANAGER, ['a']],
    ])(
      'lets %s open only the rows they may edit',
      async (_who, actor, open) => {
        for (const id of ['a', 'manager', 'leader', 'admin']) {
          const read = service.listForMember(GUILD, id, actor);
          const save = service.change(GUILD, id, change(['b']), actor);

          if (open.includes(id)) {
            await expect(read).resolves.toEqual([]);
            await expect(save).resolves.toEqual([BOND_WITH_B]);
            await service.change(GUILD, id, change([], ['b']), actor);
          } else {
            await expect(read).rejects.toThrow(ForbiddenException);
            await expect(save).rejects.toThrow(ForbiddenException);
            expect(pairs).toEqual([]);
          }
        }
      },
    );

    it.each([['x'], ['nobody']])(
      'treats member %s, not in the active Guild, as missing',
      async (id) => {
        await expect(service.listForMember(GUILD, id, ADMIN)).rejects.toThrow(
          NotFoundException,
        );
        await expect(
          service.change(GUILD, id, change(['b']), ADMIN),
        ).rejects.toThrow(NotFoundException);
        expect(pairs).toEqual([]);
      },
    );

    it('lets a Manager bond a Member with a Manager, Guild Leader or Admin', async () => {
      const bonds = await service.change(
        GUILD,
        'a',
        change(['manager', 'leader', 'admin']),
        MANAGER,
      );

      expect(bonds.map((bond) => bond.characterId)).toEqual([
        'admin',
        'leader',
        'manager',
      ]);
    });

    it('adds and removes in one save, keeping a Bond declared meanwhile', async () => {
      await service.add(A, ['b']);
      // Declared by the other side after the manager's dialog opened.
      await service.add(actorOf('leader'), ['a']);

      const bonds = await service.change(
        GUILD,
        'a',
        change(['c'], ['b']),
        MANAGER,
      );

      expect(bonds.map((bond) => bond.characterId)).toEqual(['c', 'leader']);
    });

    it('succeeds on adding a Bond already there and removing one that is gone', async () => {
      await service.add(A, ['b']);

      await expect(
        service.change(GUILD, 'a', change(['b'], ['c']), MANAGER),
      ).resolves.toEqual([BOND_WITH_B]);
    });

    it.each([
      ['an add', change(['c']), ['Bình'], ['Bình', 'Cường']],
      ['a removal', change([], ['b']), ['Bình'], []],
      ['both at once', change(['c'], ['b']), ['Bình'], ['Cường']],
    ])(
      'reports the names before and after %s',
      async (_case, sent, before, after) => {
        await service.add(A, ['b']);
        const report = jest.fn();

        await service.change(GUILD, 'a', sent, MANAGER, report);

        expect(report.mock.calls).toEqual([[{ before, after }]]);
      },
    );

    it('reports an empty list, ordered by name, for a member without Bonds', async () => {
      const report = jest.fn();

      await service.change(GUILD, 'a', change(['manager', 'c']), ADMIN, report);

      expect(report).toHaveBeenCalledWith({
        before: [],
        after: ['Cường', 'Giang'],
      });
    });

    it('reads before and after in the transaction that writes', async () => {
      reads.mockClear();

      await service.change(GUILD, 'a', change(['c']), MANAGER, jest.fn());

      expect(transactionReads).toHaveBeenCalledTimes(2);
      expect(reads).not.toHaveBeenCalled();
    });

    it.each([
      ['a row the caller may not edit', 'leader', change(['b'])],
      ['a save that is not valid', 'a', change(['x'])],
    ])('reports nothing for %s', async (_case, id, sent) => {
      const report = jest.fn();

      await expect(
        service.change(GUILD, id, sent, MANAGER, report),
      ).rejects.toThrow();

      expect(report).not.toHaveBeenCalled();
    });

    it.each([
      ['the member themselves', change(['a'], ['b']), BadRequestException],
      ['an id in both lists', change(['c'], ['c', 'b']), BadRequestException],
      [
        'a member of another Guild',
        change(['c', 'x'], ['b']),
        NotFoundException,
      ],
    ])('refuses %s and saves nothing', async (_case, sent, error) => {
      await service.add(A, ['b']);

      await expect(service.change(GUILD, 'a', sent, MANAGER)).rejects.toThrow(
        error,
      );
      await expect(service.listOwn(A)).resolves.toEqual([BOND_WITH_B]);
    });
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

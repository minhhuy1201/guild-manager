import { GuildClass, GuildRole } from '@guild/shared/enums';

import { CatRaceModule } from '../modules/cat-race/cat-race.module';
import { DiscordBotModule } from '../modules/discord-bot/discord-bot.module';
import {
  GUILD_A,
  GUILD_B,
  startIsolationApp,
  type IsolationApp,
} from './isolation-app';

const ADMIN_A = 'cr-discord-admin-a';
const ADMIN_B = 'cr-discord-admin-b';

const MEMBER_A1 = 'cr-member-a1';
const MEMBER_A2 = 'cr-member-a2';
const MEMBER_B1 = 'cr-member-b1';
const MEMBER_B2 = 'cr-member-b2';

const EVENT_A = 'cr-event-a';
const EVENT_B = 'cr-event-b';
const PRIZE_B = 'cr-prize-b';
const ROUND_B = 'cr-round-b';

const UNKNOWN_MEMBER = 'Có thành viên không tồn tại.';

/**
 * Cat race routes against a real PostgreSQL with two Guilds: a Guild sees, prefills from and writes
 * only its own events, an event id of the other Guild answers 404 on every route, and a roster
 * holds only members of the event's Guild.
 */
describe('cat races across Guilds (real Postgres)', () => {
  let harness: IsolationApp;
  let prisma: IsolationApp['prisma'];

  beforeAll(async () => {
    harness = await startIsolationApp([CatRaceModule, DiscordBotModule]);
    prisma = harness.prisma;
  });

  afterAll(async () => {
    await harness.close();
  });

  beforeEach(async () => {
    await cleanUp();

    const base = { guildClass: GuildClass.CUU_LINH };
    await prisma.character.createMany({
      data: [
        {
          ...base,
          id: 'cr-admin-a',
          name: 'Admin A',
          guildId: GUILD_A,
          discordId: ADMIN_A,
          role: GuildRole.ADMIN,
        },
        {
          ...base,
          id: 'cr-admin-b',
          name: 'Admin B',
          guildId: GUILD_B,
          discordId: ADMIN_B,
          role: GuildRole.ADMIN,
        },
        { ...base, id: MEMBER_A1, name: 'Mèo A1', guildId: GUILD_A },
        { ...base, id: MEMBER_A2, name: 'Mèo A2', guildId: GUILD_A },
        { ...base, id: MEMBER_B1, name: 'Mèo B1', guildId: GUILD_B },
        { ...base, id: MEMBER_B2, name: 'Mèo B2', guildId: GUILD_B },
      ],
    });
    // Guild B's event is the newest one in the table, so a prefill that ignored the Guild would
    // pick it up.
    await prisma.catRaceEvent.create({
      data: {
        id: EVENT_A,
        guildId: GUILD_A,
        name: 'Đua A',
        mode: 'STANDARD',
        createdById: ADMIN_A,
        createdAt: new Date('2026-12-01T12:00:00.000Z'),
        participants: {
          create: [
            { characterId: MEMBER_A1, tickets: 1 },
            { characterId: MEMBER_A2, tickets: 1 },
          ],
        },
        prizes: {
          create: [{ name: 'Quà A', quantity: 1, tier: 'LOW', sortOrder: 0 }],
        },
      },
    });
    await prisma.catRaceEvent.create({
      data: {
        id: EVENT_B,
        guildId: GUILD_B,
        name: 'Đua B',
        mode: 'STANDARD',
        createdById: ADMIN_B,
        createdAt: new Date('2026-12-10T12:00:00.000Z'),
        participants: {
          create: [
            { characterId: MEMBER_B1, tickets: 1 },
            { characterId: MEMBER_B2, tickets: 1 },
          ],
        },
        prizes: {
          create: [
            {
              id: PRIZE_B,
              name: 'Quà B',
              quantity: 2,
              tier: 'HIGH',
              sortOrder: 0,
              entrants: { create: [{ characterId: MEMBER_B2 }] },
              rounds: {
                create: [
                  {
                    id: ROUND_B,
                    winnerCharacterId: MEMBER_B1,
                    winnerName: 'Mèo B1',
                    winnerGuildClass: GuildClass.CUU_LINH,
                    winnerTickets: 1,
                    entrantCount: 2,
                    totalTickets: 2,
                    drawnById: ADMIN_B,
                    drawnAt: new Date('2026-12-10T12:05:00.000Z'),
                  },
                ],
              },
            },
          ],
        },
      },
    });
  });

  afterEach(cleanUp);

  /** Remove every row this suite writes; participants, prizes and rounds go with their event. */
  async function cleanUp(): Promise<void> {
    await prisma.catRaceEvent.deleteMany({});
    await prisma.character.deleteMany({
      where: { id: { startsWith: 'cr-' } },
    });
  }

  /**
   * Guild B's event with everything under it, to prove a refused request changed nothing.
   * @returns The event row and its children
   */
  function eventB() {
    return prisma.catRaceEvent.findUniqueOrThrow({
      where: { id: EVENT_B },
      include: {
        participants: true,
        prizes: { include: { entrants: true, rounds: true } },
      },
    });
  }

  it('lists only the active Guild’s events', async () => {
    const { status, json } = await harness.send(ADMIN_A, 'GET', '/cat-races');

    expect(status).toBe(200);
    expect((json as { id: string }[]).map((event) => event.id)).toEqual([
      EVENT_A,
    ]);
  });

  it('prefills from the active Guild’s latest event, not the newest in the table', async () => {
    const { status, json } = await harness.send(
      ADMIN_A,
      'GET',
      '/cat-races/prefill',
    );

    expect(status).toBe(200);
    expect(json).toEqual([{ name: 'Quà A', quantity: 1, tier: 'LOW' }]);
  });

  it('creates an event in the active Guild', async () => {
    const { status, json } = await harness.send(ADMIN_B, 'POST', '/cat-races', {
      name: 'Đua B2',
      mode: 'STANDARD',
      participants: [{ characterId: MEMBER_B1, tickets: 1 }],
      prizes: [{ name: 'Quà', quantity: 1, tier: 'LOW' }],
    });

    expect(status).toBe(201);
    const created = await prisma.catRaceEvent.findUniqueOrThrow({
      where: { id: (json as { id: string }).id },
    });
    expect(created.guildId).toBe(GUILD_B);
  });

  it('refuses a new event whose roster holds a member of the other Guild', async () => {
    const { status, json } = await harness.send(ADMIN_A, 'POST', '/cat-races', {
      name: 'Đua lẫn',
      mode: 'STANDARD',
      participants: [
        { characterId: MEMBER_A1, tickets: 1 },
        { characterId: MEMBER_B1, tickets: 1 },
      ],
      prizes: [{ name: 'Quà', quantity: 1, tier: 'LOW' }],
    });

    expect(status).toBe(400);
    expect(json).toMatchObject({ message: UNKNOWN_MEMBER });
    await expect(
      prisma.catRaceEvent.count({ where: { guildId: GUILD_A } }),
    ).resolves.toBe(1);
  });

  it('refuses to put a member of the other Guild on an event’s roster', async () => {
    const { status, json } = await harness.send(
      ADMIN_A,
      'PUT',
      `/cat-races/${EVENT_A}/participants`,
      {
        participants: [
          { characterId: MEMBER_A1, tickets: 1 },
          { characterId: MEMBER_B1, tickets: 1 },
        ],
      },
    );

    expect(status).toBe(400);
    expect(json).toMatchObject({ message: UNKNOWN_MEMBER });
    await expect(
      prisma.catRaceParticipant.count({
        where: { eventId: EVENT_A, characterId: MEMBER_B1 },
      }),
    ).resolves.toBe(0);
  });

  describe('after a participant moved to the other Guild', () => {
    beforeEach(async () => {
      await prisma.character.update({
        where: { id: MEMBER_A2 },
        data: { guildId: GUILD_B },
      });
    });

    /**
     * Replace the roster of Guild A's event.
     * @param ids - The new participants, one ticket each
     * @returns The response
     */
    function putRoster(ids: string[]) {
      return harness.send(
        ADMIN_A,
        'PUT',
        `/cat-races/${EVENT_A}/participants`,
        {
          participants: ids.map((characterId) => ({ characterId, tickets: 1 })),
        },
      );
    }

    /**
     * Who is on the roster of Guild A's event.
     * @returns Character ids, sorted
     */
    async function rosterA(): Promise<string[]> {
      const rows = await prisma.catRaceParticipant.findMany({
        where: { eventId: EVENT_A },
        orderBy: { characterId: 'asc' },
      });

      return rows.map((row) => row.characterId);
    }

    it.each([
      ['unchanged', [MEMBER_A1, MEMBER_A2]],
      ['with someone added', ['cr-admin-a', MEMBER_A1, MEMBER_A2]],
      ['with the mover taken off', [MEMBER_A1]],
    ])('saves the roster %s', async (_case, ids) => {
      const { status } = await putRoster(ids);

      expect(status).toBe(200);
      await expect(rosterA()).resolves.toEqual(ids);
    });

    it('still refuses a newcomer from the other Guild', async () => {
      const { status, json } = await putRoster([
        MEMBER_A1,
        MEMBER_A2,
        MEMBER_B1,
      ]);

      expect(status).toBe(400);
      expect(json).toMatchObject({ message: UNKNOWN_MEMBER });
      await expect(rosterA()).resolves.toEqual([MEMBER_A1, MEMBER_A2]);
    });
  });

  it.each([
    ['reading', 'GET', `/cat-races/${EVENT_B}`, undefined],
    ['renaming', 'PATCH', `/cat-races/${EVENT_B}`, { name: 'Chiếm' }],
    ['deleting', 'DELETE', `/cat-races/${EVENT_B}`, undefined],
    [
      'replacing the roster of',
      'PUT',
      `/cat-races/${EVENT_B}/participants`,
      { participants: [{ characterId: MEMBER_B1, tickets: 1 }] },
    ],
    [
      'adding a prize to',
      'POST',
      `/cat-races/${EVENT_B}/prizes`,
      { name: 'Quà lạ', quantity: 1, tier: 'LOW' },
    ],
    [
      'editing a prize of',
      'PATCH',
      `/cat-races/${EVENT_B}/prizes/${PRIZE_B}`,
      { name: 'Đổi' },
    ],
    [
      'deleting a prize of',
      'DELETE',
      `/cat-races/${EVENT_B}/prizes/${PRIZE_B}`,
      undefined,
    ],
    [
      'replacing the entrants of',
      'PUT',
      `/cat-races/${EVENT_B}/prizes/${PRIZE_B}/entrants`,
      { characterIds: [MEMBER_B1] },
    ],
    [
      'drawing a round in',
      'POST',
      `/cat-races/${EVENT_B}/rounds`,
      { prizeId: PRIZE_B },
    ],
    [
      'voiding a round of',
      'POST',
      `/cat-races/${EVENT_B}/rounds/${ROUND_B}/void`,
      { reason: 'nhầm' },
    ],
    ['ending', 'POST', `/cat-races/${EVENT_B}/end`, undefined],
    ['announcing', 'POST', `/cat-races/${EVENT_B}/announce`, undefined],
  ])(
    'answers 404 to %s a Guild B event and leaves it untouched',
    async (_case, method, path, body) => {
      const before = await eventB();

      const { status } = await harness.send(ADMIN_A, method, path, body);

      expect(status).toBe(404);
      await expect(eventB()).resolves.toEqual(before);
    },
  );
});

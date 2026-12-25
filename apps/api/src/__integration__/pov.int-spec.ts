import { GuildClass, GuildRole } from '@guild/shared/enums';

import { PovModule } from '../modules/pov/pov.module';
import {
  GUILD_A,
  GUILD_B,
  startIsolationApp,
  type IsolationApp,
} from './isolation-app';

const NOW = new Date('2026-12-15T05:00:00.000Z');

const ADMIN_A = 'pv-discord-admin-a';
const MEMBER_A = 'pv-discord-member-a';
const MEMBER_B = 'pv-discord-member-b';
/** Submitted a POV while in Guild B, then moved to Guild A. */
const MOVER = 'pv-discord-mover';

const ADMIN_A_ID = 'pv-admin-a';
const MEMBER_A_ID = 'pv-member-a';
const MEMBER_B_ID = 'pv-member-b';
const MOVER_ID = 'pv-mover';

const DAY_A = 'pv-day-a';
const DAY_B = 'pv-day-b';

const POV_A = 'pv-pov-a';
const POV_B = 'pv-pov-b';
const POV_MOVER = 'pv-pov-mover';

/** A scrim that started before NOW, so its POVs can be listed and opened. */
const STARTED_DAY = {
  dateTime: new Date('2026-12-13T13:00:00.000Z'),
  deadline: new Date('2026-12-13T04:00:00.000Z'),
  weekStart: new Date('2026-12-06T17:00:00.000Z'),
  isGuildWar: false,
};

/**
 * POV routes against a real PostgreSQL with two Guilds: the day list, a day's POVs, opening,
 * hiding, deleting and "my POVs" all go through the battle day's Guild, so a POV of the other Guild
 * answers 404 and stays untouched, even for the member who submitted it before changing Guild.
 */
describe('POVs across Guilds (real Postgres)', () => {
  let harness: IsolationApp;
  let prisma: IsolationApp['prisma'];

  beforeAll(async () => {
    harness = await startIsolationApp([PovModule], NOW);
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
          id: ADMIN_A_ID,
          name: 'Admin A',
          guildId: GUILD_A,
          discordId: ADMIN_A,
          role: GuildRole.ADMIN,
        },
        {
          ...base,
          id: MEMBER_A_ID,
          name: 'Mèo A',
          guildId: GUILD_A,
          discordId: MEMBER_A,
        },
        {
          ...base,
          id: MEMBER_B_ID,
          name: 'Mèo B',
          guildId: GUILD_B,
          discordId: MEMBER_B,
        },
        {
          ...base,
          id: MOVER_ID,
          name: 'Mèo Chuyển',
          guildId: GUILD_A,
          discordId: MOVER,
        },
      ],
    });
    await prisma.battleSession.createMany({
      data: [
        { ...STARTED_DAY, id: DAY_A, guildId: GUILD_A },
        { ...STARTED_DAY, id: DAY_B, guildId: GUILD_B },
      ],
    });
    const pov = {
      matchIndex: 1,
      guildClass: GuildClass.CUU_LINH,
      url: 'https://youtu.be/dQw4w9WgXcQ',
      submittedAt: new Date('2026-12-13T14:00:00.000Z'),
    };
    await prisma.pov.createMany({
      data: [
        {
          ...pov,
          id: POV_A,
          battleSessionId: DAY_A,
          submitterId: MEMBER_A_ID,
          submitterName: 'Mèo A',
        },
        {
          ...pov,
          id: POV_B,
          battleSessionId: DAY_B,
          submitterId: MEMBER_B_ID,
          submitterName: 'Mèo B',
        },
        {
          ...pov,
          id: POV_MOVER,
          battleSessionId: DAY_B,
          matchIndex: 2,
          submitterId: MOVER_ID,
          submitterName: 'Mèo Chuyển',
        },
      ],
    });
  });

  afterEach(cleanUp);

  /** Remove every row this suite writes; POVs and their views go with their battle day. */
  async function cleanUp(): Promise<void> {
    await prisma.battleSession.deleteMany({
      where: { id: { startsWith: 'pv-' } },
    });
    await prisma.character.deleteMany({
      where: { id: { startsWith: 'pv-' } },
    });
  }

  /**
   * Guild B's POVs with their views, to prove a refused request changed nothing.
   * @returns The POV rows of Guild B's day
   */
  function povsOfB() {
    return prisma.pov.findMany({
      where: { battleSessionId: DAY_B },
      include: { views: true },
      orderBy: { id: 'asc' },
    });
  }

  it('lists only the active Guild’s days with a POV', async () => {
    const { status, json } = await harness.send(
      ADMIN_A,
      'GET',
      '/povs/days?hasPov=true',
    );

    expect(status).toBe(200);
    const page = json as { items: { sessionId: string }[]; total: number };
    expect(page.items.map((day) => day.sessionId)).toEqual([DAY_A]);
    expect(page.total).toBe(1);
  });

  it('opens a POV of the active Guild', async () => {
    const { status } = await harness.send(
      ADMIN_A,
      'POST',
      `/povs/${POV_A}/open`,
    );

    expect(status).toBe(200);
  });

  it('tells an Admin which Guild a POV belongs to, logging no view', async () => {
    const before = await povsOfB();

    const { status, json } = await harness.send(
      ADMIN_A,
      'POST',
      `/povs/${POV_B}/open`,
    );

    expect(status).toBe(200);
    expect(json).toEqual({ status: 'OTHER_GUILD', guildId: GUILD_B });
    await expect(povsOfB()).resolves.toEqual(before);
  });

  it('leaves out of "my POVs" the ones submitted in the other Guild', async () => {
    const { status, json } = await harness.send(MOVER, 'GET', '/povs/mine');

    expect(status).toBe(200);
    expect(json).toMatchObject({ items: [], total: 0 });
  });

  it.each([
    ['reading the POVs of', ADMIN_A, 'GET', `/povs/days/${DAY_B}`, undefined],
    [
      'opening, as a Member,',
      MEMBER_A,
      'POST',
      `/povs/${POV_B}/open`,
      undefined,
    ],
    ['hiding', ADMIN_A, 'PUT', `/povs/${POV_B}/hidden`, { hidden: true }],
    [
      'deleting, as its own submitter,',
      MOVER,
      'DELETE',
      `/povs/${POV_MOVER}`,
      undefined,
    ],
  ])(
    'answers 404 to %s a Guild B POV and leaves it untouched',
    async (_case, actor, method, path, body) => {
      const before = await povsOfB();

      const { status } = await harness.send(actor, method, path, body);

      expect(status).toBe(404);
      await expect(povsOfB()).resolves.toEqual(before);
    },
  );
});

import { Capability, GuildClass, GuildRole } from '@guild/shared/enums';

import { CharactersModule } from '../modules/characters/characters.module';
import {
  GUILD_A,
  GUILD_B,
  startIsolationApp,
  type IsolationApp,
} from './isolation-app';

/** Discord IDs of the actors. */
const ADMIN_A = 'gl-discord-admin-a';
const ADMIN_B = 'gl-discord-admin-b';
const LEADER_A = 'gl-discord-leader-a';

/** Row ids. Every row of this suite starts with `gl-`, so clean-up never touches another suite's. */
const ADMIN_A_ID = 'gl-admin-a';
const ADMIN_B_ID = 'gl-admin-b';
const LEADER_A_ID = 'gl-leader-a';
const OTHER_LEADER_A_ID = 'gl-leader-a-2';
const MEMBER_A_ID = 'gl-member-a';
const MANAGER_A_ID = 'gl-manager-a';
const MEMBER_B_ID = 'gl-member-b';

/** Snowflakes for a new member and a re-linked one; named so the secret scanner reads them as data. */
const NEWCOMER_SNOWFLAKE = '300000000000000001';
const RELINKED_SNOWFLAKE = '300000000000000002';

/** The cap the spec sets: at most five Guild Leaders per Guild. */
const MAX_GUILD_LEADERS = 5;

/**
 * The advisory-lock key prefix the member service takes per Guild before counting Guild Leaders.
 * Written out because the suite reaches the app over HTTP only, not through the module's internals.
 */
const LEADER_LOCK_PREFIX = 'guild-leaders:';

/** How long both racing requests get to reach the lock before the test lets it go. */
const BOTH_IN_FLIGHT_MS = 500;

const LEADERS_FULL = `Bang này đã đủ ${MAX_GUILD_LEADERS} Đương Gia. Hãy bãi nhiệm một người trước khi phong thêm.`;

/**
 * The Guild Leader ("Đương Gia") against a real PostgreSQL: the rank rules on member writes, the cap
 * of five per Guild under its advisory lock, and the last-Admin guard counting the whole Federation.
 */
describe('Guild Leader (real Postgres)', () => {
  let harness: IsolationApp;
  let prisma: IsolationApp['prisma'];

  beforeAll(async () => {
    harness = await startIsolationApp([CharactersModule]);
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
          id: ADMIN_B_ID,
          name: 'Admin B',
          guildId: GUILD_B,
          discordId: ADMIN_B,
          role: GuildRole.ADMIN,
        },
        {
          ...base,
          id: LEADER_A_ID,
          name: 'Đương Gia A',
          guildId: GUILD_A,
          discordId: LEADER_A,
          role: GuildRole.GUILD_LEADER,
        },
        {
          ...base,
          id: OTHER_LEADER_A_ID,
          name: 'Đương Gia A2',
          guildId: GUILD_A,
          role: GuildRole.GUILD_LEADER,
        },
        {
          ...base,
          id: MANAGER_A_ID,
          name: 'Quản lý A',
          guildId: GUILD_A,
          role: GuildRole.MANAGER,
          capabilities: [Capability.POV],
        },
        { ...base, id: MEMBER_A_ID, name: 'Mèo A', guildId: GUILD_A },
        { ...base, id: MEMBER_B_ID, name: 'Mèo B', guildId: GUILD_B },
      ],
    });
  });

  afterEach(cleanUp);

  /** Remove every row this suite writes. */
  async function cleanUp(): Promise<void> {
    await prisma.character.deleteMany({ where: { id: { startsWith: 'gl-' } } });
  }

  /**
   * Read the role of one row.
   * @param id - Member id
   * @returns Its stored role, or null when the row is gone
   */
  async function roleOf(id: string): Promise<string | null> {
    const row = await prisma.character.findUnique({ where: { id } });

    return row?.role ?? null;
  }

  /**
   * Add plain members of one Guild who already lead it.
   * @param guildId - Their Guild
   * @param count - How many
   * @param prefix - Id prefix, unique per call
   * @returns A promise resolving once written
   */
  async function addLeaders(
    guildId: string,
    count: number,
    prefix: string,
  ): Promise<void> {
    await prisma.character.createMany({
      data: Array.from({ length: count }, (_, index) => ({
        id: `gl-${prefix}-${index}`,
        name: `Đương Gia ${prefix} ${index}`,
        guildClass: GuildClass.CUU_LINH,
        guildId,
        role: GuildRole.GUILD_LEADER,
      })),
    });
  }

  describe('member writes by a Guild Leader', () => {
    it('makes a member of their Guild a Manager with Grants', async () => {
      const { status, json } = await harness.send(
        LEADER_A,
        'PATCH',
        `/characters/${MEMBER_A_ID}`,
        { role: GuildRole.MANAGER, capabilities: [Capability.TACTICS] },
      );

      expect(status).toBe(200);
      expect(json).toMatchObject({
        role: GuildRole.MANAGER,
        capabilities: [Capability.TACTICS],
      });
    });

    it('takes a Manager back to Member, Grants emptied', async () => {
      const { status } = await harness.send(
        LEADER_A,
        'PATCH',
        `/characters/${MANAGER_A_ID}`,
        { role: GuildRole.MEMBER },
      );

      expect(status).toBe(200);
      await expect(
        prisma.character.findUnique({ where: { id: MANAGER_A_ID } }),
      ).resolves.toMatchObject({ role: GuildRole.MEMBER, capabilities: [] });
    });

    it('adds a member with a Discord ID, then edits and deletes them', async () => {
      const created = await harness.send(LEADER_A, 'POST', '/characters', {
        name: 'gl Mèo Mới',
        guildClass: GuildClass.TO_VAN,
        discordId: NEWCOMER_SNOWFLAKE,
      });
      expect(created.status).toBe(201);
      const { id } = created.json as { id: string };

      try {
        const edited = await harness.send(
          LEADER_A,
          'PATCH',
          `/characters/${id}`,
          { discordId: RELINKED_SNOWFLAKE },
        );
        expect(edited.status).toBe(200);

        const deleted = await harness.send(
          LEADER_A,
          'DELETE',
          `/characters/${id}`,
        );
        expect(deleted.status).toBe(204);
      } finally {
        await prisma.character.deleteMany({ where: { id } });
      }
    });

    it.each([GuildRole.GUILD_LEADER, GuildRole.ADMIN])(
      'cannot appoint %s',
      async (role) => {
        const { status } = await harness.send(
          LEADER_A,
          'PATCH',
          `/characters/${MEMBER_A_ID}`,
          { role },
        );

        expect(status).toBe(403);
        await expect(roleOf(MEMBER_A_ID)).resolves.toBe(GuildRole.MEMBER);
      },
    );

    it.each([
      ['an Admin', ADMIN_A_ID, GuildRole.ADMIN],
      ['another Guild Leader', OTHER_LEADER_A_ID, GuildRole.GUILD_LEADER],
      ['their own row', LEADER_A_ID, GuildRole.GUILD_LEADER],
    ])('cannot edit or delete %s', async (_who, id, role) => {
      const edited = await harness.send(
        LEADER_A,
        'PATCH',
        `/characters/${id}`,
        {
          name: 'Bị Sửa',
        },
      );
      const deleted = await harness.send(
        LEADER_A,
        'DELETE',
        `/characters/${id}`,
      );

      expect(edited.status).toBe(403);
      expect(deleted.status).toBe(403);
      await expect(roleOf(id)).resolves.toBe(role);
    });

    it('cannot move a member to another Guild', async () => {
      const { status } = await harness.send(
        LEADER_A,
        'PATCH',
        `/characters/${MEMBER_A_ID}`,
        { guildId: GUILD_B },
      );

      expect(status).toBe(403);
    });

    it('answers 404 for a member of the other Guild', async () => {
      const edited = await harness.send(
        LEADER_A,
        'PATCH',
        `/characters/${MEMBER_B_ID}`,
        { role: GuildRole.MANAGER },
      );
      const deleted = await harness.send(
        LEADER_A,
        'DELETE',
        `/characters/${MEMBER_B_ID}`,
      );

      expect(edited.status).toBe(404);
      expect(deleted.status).toBe(404);
      await expect(roleOf(MEMBER_B_ID)).resolves.toBe(GuildRole.MEMBER);
    });
  });

  describe(`at most ${MAX_GUILD_LEADERS} Guild Leaders per Guild`, () => {
    it('lets an Admin appoint up to the cap, then refuses in Vietnamese', async () => {
      // Guild A already has two; three more fill it.
      await addLeaders(GUILD_A, MAX_GUILD_LEADERS - 3, 'fill');

      const fifth = await harness.send(
        ADMIN_A,
        'PATCH',
        `/characters/${MANAGER_A_ID}`,
        { role: GuildRole.GUILD_LEADER },
      );
      expect(fifth.status).toBe(200);
      await expect(
        prisma.character.findUnique({ where: { id: MANAGER_A_ID } }),
      ).resolves.toMatchObject({
        role: GuildRole.GUILD_LEADER,
        capabilities: [],
      });

      const sixth = await harness.send(
        ADMIN_A,
        'PATCH',
        `/characters/${MEMBER_A_ID}`,
        { role: GuildRole.GUILD_LEADER },
      );
      expect(sixth.status).toBe(400);
      expect(sixth.json).toMatchObject({ message: LEADERS_FULL });
      await expect(roleOf(MEMBER_A_ID)).resolves.toBe(GuildRole.MEMBER);
    });

    it('counts per Guild: a full Guild A does not stop Guild B', async () => {
      await addLeaders(GUILD_A, MAX_GUILD_LEADERS - 2, 'fill');

      const { status } = await harness.send(
        ADMIN_B,
        'PATCH',
        `/characters/${MEMBER_B_ID}`,
        { role: GuildRole.GUILD_LEADER },
      );

      expect(status).toBe(200);
    });

    it('two appointments at once for the last seat: exactly one lands', async () => {
      await addLeaders(GUILD_A, MAX_GUILD_LEADERS - 3, 'fill');

      // Hold Guild A's lock so both requests are in flight together: without the service's own lock
      // each would count four while the other waits for nothing, and both would land.
      const lockKey = `${LEADER_LOCK_PREFIX}${GUILD_A}`;
      let release = (): void => undefined;
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      let held = (): void => undefined;
      const isHeld = new Promise<void>((resolve) => {
        held = resolve;
      });
      const holder = prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
          held();
          await released;
        },
        { timeout: 20000 },
      );
      await isHeld;

      const sent = Promise.all(
        [MEMBER_A_ID, MANAGER_A_ID].map((id) =>
          harness.send(ADMIN_A, 'PATCH', `/characters/${id}`, {
            role: GuildRole.GUILD_LEADER,
          }),
        ),
      );
      await new Promise((resolve) => setTimeout(resolve, BOTH_IN_FLIGHT_MS));
      release();
      await holder;
      const results = await sent;

      expect(
        results.map((result) => result.status).sort((a, b) => a - b),
      ).toEqual([200, 400]);
      await expect(
        prisma.character.count({
          where: { guildId: GUILD_A, role: GuildRole.GUILD_LEADER },
        }),
      ).resolves.toBe(MAX_GUILD_LEADERS);
    });
  });

  describe('the last Admin counts the whole Federation', () => {
    it('lets the only Admin of Guild A step down while Guild B has one', async () => {
      const { status } = await harness.send(
        ADMIN_A,
        'PATCH',
        `/characters/${ADMIN_A_ID}`,
        { role: GuildRole.GUILD_LEADER },
      );

      expect(status).toBe(200);
      await expect(roleOf(ADMIN_A_ID)).resolves.toBe(GuildRole.GUILD_LEADER);
    });

    it('refuses once no other Admin is left anywhere', async () => {
      await prisma.character.update({
        where: { id: ADMIN_B_ID },
        data: { role: GuildRole.MEMBER },
      });
      await expect(
        prisma.character.count({ where: { role: GuildRole.ADMIN } }),
      ).resolves.toBe(1);

      const { status } = await harness.send(
        ADMIN_A,
        'PATCH',
        `/characters/${ADMIN_A_ID}`,
        { role: GuildRole.MEMBER },
      );

      expect(status).toBe(400);
      await expect(roleOf(ADMIN_A_ID)).resolves.toBe(GuildRole.ADMIN);
    });
  });
});

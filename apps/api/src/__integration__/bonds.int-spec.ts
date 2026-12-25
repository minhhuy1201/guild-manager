import { Capability, GuildClass, GuildRole } from '@guild/shared/enums';

import { AuditModule } from '../modules/audit/audit.module';
import { BondsModule } from '../modules/bonds/bonds.module';
import {
  GUILD_A,
  GUILD_B,
  startIsolationApp,
  type IsolationApp,
} from './isolation-app';

const BUILDER_A = 'bond-discord-builder-a';
const MEMBER_A = 'bond-discord-member-a';

/**
 * The Bond routes against a real PostgreSQL with two Guilds: the team builder reads the pairs of the
 * Guild on screen, a pair split across Guilds shows nowhere, and a manager opens members of the
 * Guild on screen only.
 */
describe('Guild Bond pairs (real Postgres)', () => {
  let harness: IsolationApp;
  let prisma: IsolationApp['prisma'];

  beforeAll(async () => {
    harness = await startIsolationApp([BondsModule, AuditModule]);
    prisma = harness.prisma;
  });

  afterAll(async () => {
    await harness.close();
  });

  beforeEach(async () => {
    await cleanUp();

    const inA = { guildClass: GuildClass.CUU_LINH, guildId: GUILD_A };
    const inB = { guildClass: GuildClass.CUU_LINH, guildId: GUILD_B };
    await prisma.character.createMany({
      data: [
        {
          ...inA,
          id: 'bond-a1',
          name: 'Builder A',
          discordId: BUILDER_A,
          role: GuildRole.MANAGER,
          capabilities: [Capability.TEAM_BUILDER, Capability.MEMBERS],
        },
        { ...inA, id: 'bond-a2', name: 'Member A', discordId: MEMBER_A },
        { ...inB, id: 'bond-b1', name: 'Member B1' },
        { ...inB, id: 'bond-b2', name: 'Member B2' },
      ],
    });
    await prisma.bond.createMany({
      data: [
        { characterAId: 'bond-a1', characterBId: 'bond-a2' },
        { characterAId: 'bond-a2', characterBId: 'bond-b1' },
        { characterAId: 'bond-b1', characterBId: 'bond-b2' },
      ],
    });
  });

  afterEach(cleanUp);

  /** Remove every row this suite writes; the Bonds go with their members. */
  async function cleanUp(): Promise<void> {
    await prisma.auditEntry.deleteMany({
      where: { actorDiscordId: { startsWith: 'bond-' } },
    });
    await prisma.character.deleteMany({
      where: { id: { startsWith: 'bond-' } },
    });
  }

  it('reads and saves another member’s Bonds, and audits the save', async () => {
    const saved = await harness.send(
      BUILDER_A,
      'PATCH',
      '/bonds/members/bond-a2',
      { add: [], remove: ['bond-a1'] },
    );

    expect(saved).toEqual({ status: 200, json: [] });
    await expect(
      prisma.auditEntry.findMany({
        where: { actorDiscordId: BUILDER_A },
        select: { targetId: true, before: true, after: true },
      }),
    ).resolves.toEqual([
      { targetId: 'bond-a2', before: ['Builder A'], after: [] },
    ]);

    await harness.send(BUILDER_A, 'PATCH', '/bonds/members/bond-a2', {
      add: ['bond-a1'],
      remove: [],
    });
    const read = await harness.send(BUILDER_A, 'GET', '/bonds/members/bond-a2');

    expect(read.status).toBe(200);
    expect(read.json).toMatchObject([{ characterId: 'bond-a1' }]);
  });

  it.each(['GET', 'PATCH'])(
    '%s sees only the active Guild’s members',
    async (method) => {
      const body =
        method === 'PATCH' ? { add: [], remove: ['bond-b2'] } : undefined;

      const { status } = await harness.send(
        BUILDER_A,
        method,
        '/bonds/members/bond-b1',
        body,
      );

      expect(status).toBe(404);
      await expect(prisma.bond.count()).resolves.toBeGreaterThanOrEqual(3);
    },
  );

  it.each(['GET', 'PATCH'])(
    '%s needs the MEMBERS Capability',
    async (method) => {
      const body = method === 'PATCH' ? { add: [], remove: [] } : undefined;

      const { status } = await harness.send(
        MEMBER_A,
        method,
        '/bonds/members/bond-a2',
        body,
      );

      expect(status).toBe(403);
    },
  );

  it('leaves a Bond with a member of another Guild in place', async () => {
    const { status } = await harness.send(
      BUILDER_A,
      'PATCH',
      '/bonds/members/bond-a2',
      { add: [], remove: ['bond-b1'] },
    );

    expect(status).toBe(200);
    await expect(
      prisma.bond.count({
        where: { characterAId: 'bond-a2', characterBId: 'bond-b1' },
      }),
    ).resolves.toBe(1);
  });

  it('does not audit a save on the caller’s own row', async () => {
    const admin = 'bond-discord-admin';
    await prisma.character.create({
      data: {
        id: 'bond-a3',
        name: 'Admin A',
        discordId: admin,
        role: GuildRole.ADMIN,
        guildClass: GuildClass.CUU_LINH,
        guildId: GUILD_A,
      },
    });

    const { status } = await harness.send(
      admin,
      'PATCH',
      '/bonds/members/bond-a3',
      { add: ['bond-a1'], remove: [] },
    );

    expect(status).toBe(200);
    await expect(
      prisma.auditEntry.count({ where: { actorDiscordId: admin } }),
    ).resolves.toBe(0);
  });

  it('returns only the pairs with both members in the active Guild', async () => {
    const { status, json } = await harness.send(BUILDER_A, 'GET', '/bonds');

    expect(status).toBe(200);
    expect(json).toEqual([{ characterIds: ['bond-a1', 'bond-a2'] }]);
  });

  it('refuses a member without the TEAM_BUILDER Capability', async () => {
    const { status } = await harness.send(MEMBER_A, 'GET', '/bonds');

    expect(status).toBe(403);
  });
});

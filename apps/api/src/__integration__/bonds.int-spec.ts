import { Capability, GuildClass, GuildRole } from '@guild/shared/enums';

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
 * `GET /bonds` against a real PostgreSQL with two Guilds: the team builder reads the pairs of the
 * Guild on screen, and a pair split across Guilds shows nowhere.
 */
describe('Guild Bond pairs (real Postgres)', () => {
  let harness: IsolationApp;
  let prisma: IsolationApp['prisma'];

  beforeAll(async () => {
    harness = await startIsolationApp([BondsModule]);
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
          capabilities: [Capability.TEAM_BUILDER],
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
    await prisma.character.deleteMany({
      where: { id: { startsWith: 'bond-' } },
    });
  }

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

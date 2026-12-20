import { Capability, GuildClass, GuildRole } from '@guild/shared/enums';

import { CharactersModule } from '../modules/characters/characters.module';
import {
  GUILD_A,
  GUILD_B,
  startIsolationApp,
  type IsolationApp,
} from './isolation-app';

/** Discord IDs of the actors, one per role under test. */
const MANAGER_A = 'discord-manager-a';
const ADMIN_A = 'discord-admin-a';

const MEMBER_A_ID = 'iso-member-a';
const MEMBER_B_ID = 'iso-member-b';
const MEMBER_B_NAME = 'Mèo Guild B';

/**
 * Member routes against a real PostgreSQL with two seeded Guilds: an actor of Guild A holding the id
 * of a Guild B member must get 404 and leave the row untouched. The mocked-Prisma specs can only see
 * the condition a service sends; this checks the query really filters.
 */
describe('member routes across Guilds (real Postgres)', () => {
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
    await prisma.character.deleteMany({
      where: { id: { in: [MEMBER_A_ID, MEMBER_B_ID] } },
    });
    await prisma.character.deleteMany({
      where: { discordId: { in: [MANAGER_A, ADMIN_A] } },
    });

    const base = { guildClass: GuildClass.CUU_LINH };
    await prisma.character.createMany({
      data: [
        {
          ...base,
          id: 'iso-manager-a',
          name: 'Quản lý A',
          guildId: GUILD_A,
          discordId: MANAGER_A,
          role: GuildRole.MANAGER,
          capabilities: [Capability.MEMBERS],
        },
        {
          ...base,
          id: 'iso-admin-a',
          name: 'Admin A',
          guildId: GUILD_A,
          discordId: ADMIN_A,
          role: GuildRole.ADMIN,
        },
        { ...base, id: MEMBER_A_ID, name: 'Mèo Guild A', guildId: GUILD_A },
        { ...base, id: MEMBER_B_ID, name: MEMBER_B_NAME, guildId: GUILD_B },
      ],
    });
  });

  afterEach(async () => {
    await prisma.character.deleteMany({
      where: { id: { startsWith: 'iso-' } },
    });
  });

  /**
   * Send a request to the member routes as an actor of Guild A.
   * @param discordId - Discord ID of the actor
   * @param method - HTTP method
   * @param path - Path under `/characters`
   * @param body - JSON body, if any
   * @returns The status and the parsed body
   */
  function send(
    discordId: string,
    method: string,
    path: string,
    body?: object,
  ) {
    return harness.send(discordId, method, `/characters${path}`, body);
  }

  it('lists only the members of the actor’s own Guild', async () => {
    const { status, json } = await send(MANAGER_A, 'GET', '');

    const ids = (json as { id: string }[]).map((m) => m.id);
    expect(status).toBe(200);
    expect(ids).toContain(MEMBER_A_ID);
    expect(ids).not.toContain(MEMBER_B_ID);
  });

  it('edits a member of the actor’s own Guild (control)', async () => {
    const { status } = await send(MANAGER_A, 'PATCH', `/${MEMBER_A_ID}`, {
      name: 'Mèo Đổi Tên',
    });

    expect(status).toBe(200);
  });

  it('answers 404 to an edit of a Guild B member and leaves the row alone', async () => {
    const { status } = await send(MANAGER_A, 'PATCH', `/${MEMBER_B_ID}`, {
      name: 'Bị Sửa',
    });

    expect(status).toBe(404);
    const row = await prisma.character.findUnique({
      where: { id: MEMBER_B_ID },
    });
    expect(row?.name).toBe(MEMBER_B_NAME);
  });

  it('answers 404 to a Guild move aimed at a Guild B member', async () => {
    const { status } = await send(ADMIN_A, 'PATCH', `/${MEMBER_B_ID}`, {
      guildId: GUILD_A,
    });

    expect(status).toBe(404);
    const row = await prisma.character.findUnique({
      where: { id: MEMBER_B_ID },
    });
    expect(row?.guildId).toBe(GUILD_B);
  });

  it('answers 404 to a delete of a Guild B member and keeps the row', async () => {
    const { status } = await send(ADMIN_A, 'DELETE', `/${MEMBER_B_ID}`);

    expect(status).toBe(404);
    expect(
      await prisma.character.findUnique({ where: { id: MEMBER_B_ID } }),
    ).not.toBeNull();
  });
});

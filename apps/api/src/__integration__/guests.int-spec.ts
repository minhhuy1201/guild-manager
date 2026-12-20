import { Capability, GuildClass, GuildRole } from '@guild/shared/enums';
import { GUESTS_PER_GUILD_MAX } from '@guild/shared/schemas';

import { TeamBuilderModule } from '../modules/team-builder/team-builder.module';
import {
  GUILD_A,
  GUILD_B,
  startIsolationApp,
  type IsolationApp,
} from './isolation-app';

const BUILDER_A = 'guest-discord-builder-a';
const MEMBER_A = 'guest-discord-member-a';

/** A Guest's response body as the suite reads it. */
interface GuestBody {
  id: string;
  name: string;
  guildClass: string;
}

/**
 * The Guest list routes against a real PostgreSQL with two Guilds: each Guild keeps its own list,
 * names are unique per Guild whatever their casing, and the list stops at GUESTS_PER_GUILD_MAX.
 */
describe('team builder Guest list (real Postgres)', () => {
  let harness: IsolationApp;
  let prisma: IsolationApp['prisma'];

  beforeAll(async () => {
    harness = await startIsolationApp([TeamBuilderModule]);
    prisma = harness.prisma;
  });

  afterAll(async () => {
    await harness.close();
  });

  beforeEach(async () => {
    await cleanUp();

    const base = { guildClass: GuildClass.CUU_LINH, guildId: GUILD_A };
    await prisma.character.createMany({
      data: [
        {
          ...base,
          id: 'guest-builder-a',
          name: 'Builder A',
          discordId: BUILDER_A,
          role: GuildRole.MANAGER,
          capabilities: [Capability.TEAM_BUILDER],
        },
        {
          ...base,
          id: 'guest-member-a',
          name: 'Member A',
          discordId: MEMBER_A,
        },
      ],
    });
  });

  afterEach(cleanUp);

  /** Remove every row this suite writes. */
  async function cleanUp(): Promise<void> {
    await prisma.guest.deleteMany({});
    await prisma.character.deleteMany({
      where: { id: { startsWith: 'guest-' } },
    });
  }

  /**
   * Add a Guest as the team builder of Guild A.
   * @param name - Name to send
   * @returns The status and the body
   */
  function addGuest(name: string): ReturnType<IsolationApp['send']> {
    return harness.send(BUILDER_A, 'POST', '/team-builder/guests', {
      name,
      guildClass: GuildClass.TO_VAN,
    });
  }

  it('adds, lists, edits and deletes a Guest of the active Guild', async () => {
    const created = await addGuest('  Khách Một  ');
    expect(created.status).toBe(201);
    const guest = created.json as GuestBody;
    expect(guest).toMatchObject({
      name: 'Khách Một',
      guildClass: GuildClass.TO_VAN,
    });
    expect(Object.keys(guest).sort()).toEqual(['guildClass', 'id', 'name']);

    const edited = await harness.send(
      BUILDER_A,
      'PATCH',
      `/team-builder/guests/${guest.id}`,
      { guildClass: GuildClass.HUYET_HA },
    );
    expect(edited.status).toBe(200);
    expect(edited.json).toEqual({ ...guest, guildClass: GuildClass.HUYET_HA });

    const renamed = await harness.send(
      BUILDER_A,
      'PATCH',
      `/team-builder/guests/${guest.id}`,
      { name: 'Khách Hai' },
    );
    expect(renamed.status).toBe(200);
    expect((renamed.json as GuestBody).name).toBe('Khách Hai');

    const listed = await harness.send(BUILDER_A, 'GET', '/team-builder/guests');
    expect(listed.status).toBe(200);
    expect(listed.json).toEqual([
      { id: guest.id, name: 'Khách Hai', guildClass: GuildClass.HUYET_HA },
    ]);

    const deleted = await harness.send(
      BUILDER_A,
      'DELETE',
      `/team-builder/guests/${guest.id}`,
    );
    expect(deleted.status).toBe(204);
    expect(await prisma.guest.count()).toBe(0);
  });

  it('refuses a name already on the list, whatever its casing and spacing', async () => {
    await addGuest('Khách Một');

    const { status, json } = await addGuest('  khách MỘT ');

    expect(status).toBe(409);
    expect((json as { message: string }).message).toBe(
      'Bang đã có khách trùng tên này.',
    );
    expect(await prisma.guest.count()).toBe(1);
  });

  it('refuses renaming a Guest onto another Guest’s name', async () => {
    await addGuest('Khách Một');
    const second = (await addGuest('Khách Hai')).json as GuestBody;

    const { status } = await harness.send(
      BUILDER_A,
      'PATCH',
      `/team-builder/guests/${second.id}`,
      { name: 'KHÁCH MỘT' },
    );

    expect(status).toBe(409);
  });

  it('lets two Guilds each keep a Guest of the same name', async () => {
    await prisma.guest.create({
      data: {
        guildId: GUILD_B,
        name: 'Khách Một',
        nameKey: 'khách một',
        guildClass: GuildClass.TO_VAN,
      },
    });

    const { status } = await addGuest('Khách Một');

    expect(status).toBe(201);
  });

  it(`refuses Guest number ${GUESTS_PER_GUILD_MAX + 1}`, async () => {
    await prisma.guest.createMany({
      data: Array.from({ length: GUESTS_PER_GUILD_MAX }, (_, index) => ({
        guildId: GUILD_A,
        name: `Khách ${index}`,
        nameKey: `khách ${index}`,
        guildClass: GuildClass.TO_VAN,
      })),
    });

    const { status, json } = await addGuest('Khách thừa');

    expect(status).toBe(409);
    expect((json as { message: string }).message).toContain(
      `${GUESTS_PER_GUILD_MAX} khách`,
    );
    expect(await prisma.guest.count({ where: { guildId: GUILD_A } })).toBe(
      GUESTS_PER_GUILD_MAX,
    );
  });

  it('hides another Guild’s Guests and answers 404 to editing or deleting one', async () => {
    const other = await prisma.guest.create({
      data: {
        guildId: GUILD_B,
        name: 'Khách B',
        nameKey: 'khách b',
        guildClass: GuildClass.TO_VAN,
      },
    });

    const listed = await harness.send(BUILDER_A, 'GET', '/team-builder/guests');
    const edited = await harness.send(
      BUILDER_A,
      'PATCH',
      `/team-builder/guests/${other.id}`,
      { name: 'Đổi tên' },
    );
    const deleted = await harness.send(
      BUILDER_A,
      'DELETE',
      `/team-builder/guests/${other.id}`,
    );

    expect(listed.json).toEqual([]);
    expect(edited.status).toBe(404);
    expect(deleted.status).toBe(404);
    expect(
      await prisma.guest.findUniqueOrThrow({ where: { id: other.id } }),
    ).toMatchObject({ name: 'Khách B' });
  });

  it('refuses a member without the TEAM_BUILDER Capability', async () => {
    const listed = await harness.send(MEMBER_A, 'GET', '/team-builder/guests');
    const created = await harness.send(
      MEMBER_A,
      'POST',
      '/team-builder/guests',
      {
        name: 'Khách Một',
        guildClass: GuildClass.TO_VAN,
      },
    );

    expect(listed.status).toBe(403);
    expect(created.status).toBe(403);
    expect(await prisma.guest.count()).toBe(0);
  });
});

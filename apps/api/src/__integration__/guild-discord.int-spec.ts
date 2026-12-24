import { BotChannelPurpose, GuildClass, GuildRole } from '@guild/shared/enums';
import type { GuildDiscordConfig } from '@guild/shared/schemas';

import {
  GUILD_A,
  GUILD_B,
  startIsolationApp,
  type IsolationApp,
} from './isolation-app';

const ADMIN_A = 'gd-discord-admin-a';
const ADMIN_B = 'gd-discord-admin-b';
const MEMBER_A = 'gd-discord-member-a';
const LEADER_A = 'gd-discord-leader-a';

const ROLE_A = '100000000000000001';
const ROLE_B = '100000000000000002';
const CHANNEL_1 = '200000000000000001';
const CHANNEL_2 = '200000000000000002';

/** Every purpose cleared; a test fills the ones it needs. */
const NO_CHANNELS = Object.fromEntries(
  Object.values(BotChannelPurpose).map((purpose) => [purpose, null]),
) as GuildDiscordConfig['channels'];

/** Every class cleared. */
const NO_CLASSES = Object.fromEntries(
  Object.values(GuildClass).map((guildClass) => [guildClass, null]),
) as Record<GuildClass, string | null>;

/**
 * Each Guild's Discord role and channels, and the Federation's class roles, against a real
 * PostgreSQL: the `(guildId, purpose)` and `(guildId, guildClass)` keys keep one Guild's channels
 * apart from the other's, a role marks one Guild only, a Guild Leader sets their own Guild's, and the
 * class roles are Admin only.
 */
describe('Discord configuration per Guild (real Postgres)', () => {
  let harness: IsolationApp;
  let prisma: IsolationApp['prisma'];

  beforeAll(async () => {
    harness = await startIsolationApp([]);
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
          id: 'gd-admin-a',
          name: 'Admin A',
          guildId: GUILD_A,
          discordId: ADMIN_A,
          role: GuildRole.ADMIN,
        },
        {
          ...base,
          id: 'gd-admin-b',
          name: 'Admin B',
          guildId: GUILD_B,
          discordId: ADMIN_B,
          role: GuildRole.ADMIN,
        },
        {
          ...base,
          id: 'gd-member-a',
          name: 'Mèo Guild A',
          guildId: GUILD_A,
          discordId: MEMBER_A,
        },
        {
          ...base,
          id: 'gd-leader-a',
          name: 'Đương Gia A',
          guildId: GUILD_A,
          discordId: LEADER_A,
          role: GuildRole.GUILD_LEADER,
        },
      ],
    });
  });

  afterEach(cleanUp);

  /** Remove every row this suite writes and unlink both Guilds. */
  async function cleanUp(): Promise<void> {
    await prisma.character.deleteMany({ where: { id: { startsWith: 'gd-' } } });
    await prisma.botChannel.deleteMany({});
    await prisma.classChannel.deleteMany({});
    await prisma.classRole.deleteMany({});
    await prisma.guild.updateMany({ data: { discordRoleId: null } });
  }

  it("saves the active Guild's role and channels, leaving the other Guild's alone", async () => {
    await prisma.botChannel.create({
      data: {
        guildId: GUILD_B,
        purpose: BotChannelPurpose.POV,
        channelId: CHANNEL_2,
      },
    });

    const saved = await harness.send(ADMIN_A, 'PUT', '/guilds/discord', {
      roleId: ROLE_A,
      channels: { ...NO_CHANNELS, POV: CHANNEL_1, BANG_CHIEN: CHANNEL_1 },
      classChannels: NO_CLASSES,
    });

    expect(saved.status).toBe(200);
    expect(saved.json).toEqual({
      guildId: GUILD_A,
      guildName: 'Mèo Mập Giang Hồ',
      roleId: ROLE_A,
      channels: { ...NO_CHANNELS, POV: CHANNEL_1, BANG_CHIEN: CHANNEL_1 },
      classChannels: NO_CLASSES,
    });

    const other = await harness.send(ADMIN_B, 'GET', '/guilds/discord');
    expect(other.json).toEqual({
      guildId: GUILD_B,
      guildName: 'Mèo Mập Lon Ton',
      roleId: null,
      channels: { ...NO_CHANNELS, POV: CHANNEL_2 },
      classChannels: NO_CLASSES,
    });
  });

  it('clears a channel sent as null', async () => {
    await harness.send(ADMIN_A, 'PUT', '/guilds/discord', {
      roleId: ROLE_A,
      channels: { ...NO_CHANNELS, POV: CHANNEL_1 },
      classChannels: NO_CLASSES,
    });

    const cleared = await harness.send(ADMIN_A, 'PUT', '/guilds/discord', {
      roleId: null,
      channels: NO_CHANNELS,
      classChannels: NO_CLASSES,
    });

    expect(cleared.json).toMatchObject({ roleId: null, channels: NO_CHANNELS });
    await expect(
      prisma.botChannel.count({ where: { guildId: GUILD_A } }),
    ).resolves.toBe(0);
  });

  it('refuses a role that already marks the other Guild, with 409', async () => {
    await prisma.guild.update({
      where: { id: GUILD_B },
      data: { discordRoleId: ROLE_B },
    });

    const taken = await harness.send(ADMIN_A, 'PUT', '/guilds/discord', {
      roleId: ROLE_B,
      channels: NO_CHANNELS,
      classChannels: NO_CLASSES,
    });

    expect(taken.status).toBe(409);
    await expect(
      prisma.guild.findUniqueOrThrow({ where: { id: GUILD_A } }),
    ).resolves.toMatchObject({ discordRoleId: null });
  });

  it('rejects a body missing a purpose, with 400', async () => {
    const sixChannels = Object.fromEntries(
      Object.entries(NO_CHANNELS).filter(([purpose]) => purpose !== 'POV'),
    );

    const partial = await harness.send(ADMIN_A, 'PUT', '/guilds/discord', {
      roleId: null,
      channels: sixChannels,
      classChannels: NO_CLASSES,
    });

    expect(partial.status).toBe(400);
  });

  it("saves the active Guild's class channels, leaving the other Guild's alone", async () => {
    await harness.send(ADMIN_B, 'PUT', '/guilds/discord', {
      roleId: null,
      channels: NO_CHANNELS,
      classChannels: { ...NO_CLASSES, CUU_LINH: CHANNEL_2 },
    });

    const saved = await harness.send(ADMIN_A, 'PUT', '/guilds/discord', {
      roleId: null,
      channels: NO_CHANNELS,
      classChannels: { ...NO_CLASSES, CUU_LINH: CHANNEL_1, TO_VAN: CHANNEL_1 },
    });
    expect(saved.status).toBe(200);

    // CUU_LINH and TO_VAN share one channel on purpose: unlike class roles, that is allowed.
    const own = await harness.send(ADMIN_A, 'GET', '/guilds/discord');
    expect(own.json).toMatchObject({
      classChannels: { ...NO_CLASSES, CUU_LINH: CHANNEL_1, TO_VAN: CHANNEL_1 },
    });

    const other = await harness.send(ADMIN_B, 'GET', '/guilds/discord');
    expect(other.json).toMatchObject({
      classChannels: { ...NO_CLASSES, CUU_LINH: CHANNEL_2 },
    });
  });

  it('clears a class channel sent as null, keeping the others', async () => {
    await harness.send(ADMIN_A, 'PUT', '/guilds/discord', {
      roleId: null,
      channels: NO_CHANNELS,
      classChannels: { ...NO_CLASSES, CUU_LINH: CHANNEL_1, TO_VAN: CHANNEL_2 },
    });

    await harness.send(ADMIN_A, 'PUT', '/guilds/discord', {
      roleId: null,
      channels: NO_CHANNELS,
      classChannels: { ...NO_CLASSES, TO_VAN: CHANNEL_2 },
    });

    const read = await harness.send(ADMIN_A, 'GET', '/guilds/discord');
    expect(read.json).toMatchObject({
      classChannels: { ...NO_CLASSES, TO_VAN: CHANNEL_2 },
    });
  });

  it('rejects a body missing a class, with 400', async () => {
    const sevenClasses = Object.fromEntries(
      Object.entries(NO_CLASSES).filter(
        ([guildClass]) => guildClass !== 'TO_VAN',
      ),
    );

    const partial = await harness.send(ADMIN_A, 'PUT', '/guilds/discord', {
      roleId: null,
      channels: NO_CHANNELS,
      classChannels: sevenClasses,
    });

    expect(partial.status).toBe(400);
  });

  it('keeps the role, the channels and the class channels when a save fails', async () => {
    const before = {
      roleId: ROLE_A,
      channels: { ...NO_CHANNELS, POV: CHANNEL_1 },
      classChannels: { ...NO_CLASSES, CUU_LINH: CHANNEL_1 },
    };
    await harness.send(ADMIN_A, 'PUT', '/guilds/discord', before);

    // The class channels are written last, so refusing them fails the save after every other write.
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "ClassChannel" ADD CONSTRAINT "refuse_channel_2" CHECK ("channelId" <> '${CHANNEL_2}')`,
    );
    try {
      const failed = await harness.send(ADMIN_A, 'PUT', '/guilds/discord', {
        roleId: ROLE_B,
        channels: { ...NO_CHANNELS, BANG_CHIEN: CHANNEL_2 },
        classChannels: { ...NO_CLASSES, CUU_LINH: CHANNEL_2 },
      });
      expect(failed.status).toBe(500);
    } finally {
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "ClassChannel" DROP CONSTRAINT "refuse_channel_2"',
      );
    }

    const read = await harness.send(ADMIN_A, 'GET', '/guilds/discord');
    expect(read.json).toMatchObject(before);
  });

  it('saves the class roles for the whole Federation', async () => {
    const roles = {
      ...NO_CLASSES,
      CUU_LINH: ROLE_A,
      TO_VAN: ROLE_B,
    };

    const saved = await harness.send(
      ADMIN_A,
      'PUT',
      '/guilds/class-roles',
      roles,
    );
    expect(saved.status).toBe(200);
    expect(saved.json).toEqual(roles);

    const read = await harness.send(ADMIN_B, 'GET', '/guilds/class-roles');
    expect(read.json).toEqual(roles);
  });

  it('refuses one role for two classes, with 400', async () => {
    const twice = await harness.send(ADMIN_A, 'PUT', '/guilds/class-roles', {
      ...NO_CLASSES,
      CUU_LINH: ROLE_A,
      TO_VAN: ROLE_A,
    });

    expect(twice.status).toBe(400);
    await expect(prisma.classRole.count()).resolves.toBe(0);
  });

  it.each([
    ['GET', '/guilds/discord'],
    ['PUT', '/guilds/discord'],
    ['GET', '/guilds/discord/server'],
    ['GET', '/guilds/class-roles'],
    ['PUT', '/guilds/class-roles'],
  ])('%s %s refuses a Member', async (method, path) => {
    const denied = await harness.send(
      MEMBER_A,
      method,
      path,
      method === 'PUT' ? {} : undefined,
    );

    expect(denied.status).toBe(403);
  });

  it("lets a Guild Leader set their own Guild's role and channels", async () => {
    const saved = await harness.send(LEADER_A, 'PUT', '/guilds/discord', {
      roleId: ROLE_A,
      channels: { ...NO_CHANNELS, POV: CHANNEL_1 },
      classChannels: { ...NO_CLASSES, TO_VAN: CHANNEL_2 },
    });

    expect(saved.status).toBe(200);
    expect(saved.json).toMatchObject({ guildId: GUILD_A, roleId: ROLE_A });

    const read = await harness.send(LEADER_A, 'GET', '/guilds/discord');
    expect(read.json).toMatchObject({
      guildId: GUILD_A,
      channels: { POV: CHANNEL_1 },
      classChannels: { TO_VAN: CHANNEL_2 },
    });
  });

  it.each([
    ['GET', '/guilds/class-roles'],
    ['PUT', '/guilds/class-roles'],
  ])('%s %s stays Admin only for a Guild Leader', async (method, path) => {
    const denied = await harness.send(
      LEADER_A,
      method,
      path,
      method === 'PUT' ? NO_CLASSES : undefined,
    );

    expect(denied.status).toBe(403);
    await expect(prisma.classRole.count()).resolves.toBe(0);
  });
});

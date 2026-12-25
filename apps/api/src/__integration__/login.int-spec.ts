import { ConflictException } from '@nestjs/common';
import { Capability, GuildClass, GuildRole } from '@guild/shared/enums';

import { vn } from '../__tests__/vn-date';
import { CharactersModule } from '../modules/characters/characters.module';
import { CharactersService } from '../modules/characters/characters.public';
import { GuildsService } from '../modules/guilds/guilds.public';
import {
  GUILD_A,
  GUILD_B,
  startIsolationApp,
  type IsolationApp,
} from './isolation-app';

/** A Wednesday: the days below are one still to be played and one already played. */
const NOW = vn('2026-07-22T10:00');

const ADMIN_A = 'mv-discord-admin-a';
const MEMBER_ID = 'mv-member';
const DAY_TO_PLAY = 'mv-day-to-play';
const DAY_PLAYED = 'mv-day-played';

const ROLE_A = '900000000000000001';
const ROLE_CLASS = '900000000000000002';

/**
 * Changing Guild and the sign-in's reads against a real PostgreSQL. A mocked Prisma cannot show that
 * the move really lands the member in the new Guild, lets go of the right formation cells and keeps
 * the rest, or that the role ids the sign-in reads are the ones an Admin saved.
 */
describe('moving a member between Guilds (real Postgres)', () => {
  let harness: IsolationApp;
  let prisma: IsolationApp['prisma'];
  let characters: CharactersService;
  let guilds: GuildsService;

  beforeAll(async () => {
    harness = await startIsolationApp([CharactersModule], NOW);
    prisma = harness.prisma;
    characters = harness.get(CharactersService);
    guilds = harness.get(GuildsService);
  });

  afterAll(async () => {
    await harness.close();
  });

  beforeEach(async () => {
    await cleanUp();

    await prisma.character.createMany({
      data: [
        {
          id: 'mv-admin-a',
          name: 'Admin A',
          guildClass: GuildClass.CUU_LINH,
          guildId: GUILD_A,
          discordId: ADMIN_A,
          role: GuildRole.ADMIN,
        },
        {
          id: MEMBER_ID,
          name: 'Mèo Chuyển Bang',
          guildClass: GuildClass.CUU_LINH,
          guildId: GUILD_A,
          role: GuildRole.MANAGER,
          capabilities: [Capability.MEMBERS],
        },
      ],
    });
    await prisma.battleSession.createMany({
      data: [
        {
          id: DAY_TO_PLAY,
          guildId: GUILD_A,
          dateTime: vn('2026-07-23T20:00'),
          deadline: vn('2026-07-23T11:00'),
          weekStart: vn('2026-07-20T00:00'),
          isGuildWar: false,
        },
        {
          id: DAY_PLAYED,
          guildId: GUILD_A,
          dateTime: vn('2026-07-21T20:00'),
          deadline: vn('2026-07-21T11:00'),
          weekStart: vn('2026-07-20T00:00'),
          isGuildWar: false,
        },
      ],
    });
    for (const sessionId of [DAY_TO_PLAY, DAY_PLAYED]) {
      await prisma.formationMatch.create({
        data: {
          id: `${sessionId}-match`,
          sessionId,
          matchIndex: 1,
          slots: {
            create: [
              { slotId: 'team-1-pos-1', characterId: MEMBER_ID },
              {
                slotId: 'team-1-pos-2',
                characterId: MEMBER_ID,
                note: 'giữ chỗ',
              },
            ],
          },
        },
      });
    }
  });

  afterEach(cleanUp);

  /** Remove every row this suite writes and put both Guilds' Discord roles back to unset. */
  async function cleanUp(): Promise<void> {
    await prisma.battleSession.deleteMany({
      where: { id: { startsWith: 'mv-' } },
    });
    await prisma.character.deleteMany({ where: { id: { startsWith: 'mv-' } } });
    await prisma.guild.updateMany({ data: { discordRoleId: null } });
    await prisma.classRole.deleteMany();
  }

  /**
   * The occupants of a day's slots, as stored.
   * @param sessionId - Battle day id
   * @returns slotId → characterId, for every stored slot
   */
  async function slotsOf(
    sessionId: string,
  ): Promise<Record<string, string | null>> {
    const slots = await prisma.formationSlot.findMany({
      where: { match: { sessionId } },
      orderBy: { slotId: 'asc' },
    });

    return Object.fromEntries(
      slots.map((slot) => [slot.slotId, slot.characterId]),
    );
  }

  it('changes the Guild, demotes a Manager, drops the Grants and releases only the cells still to be played', async () => {
    await characters.moveToGuild(MEMBER_ID, GUILD_B, 'SIGN_IN');

    const row = await prisma.character.findUniqueOrThrow({
      where: { id: MEMBER_ID },
    });
    expect(row.guildId).toBe(GUILD_B);
    expect(row.role).toBe(GuildRole.MEMBER);
    expect(row.capabilities).toEqual([]);

    // The cell without a note is gone, the one with a note keeps it and loses its occupant.
    expect(await slotsOf(DAY_TO_PLAY)).toEqual({ 'team-1-pos-2': null });
    // A played day is the record of what happened and stays as it was.
    expect(await slotsOf(DAY_PLAYED)).toEqual({
      'team-1-pos-1': MEMBER_ID,
      'team-1-pos-2': MEMBER_ID,
    });

    const [toPlay, played] = await Promise.all(
      [DAY_TO_PLAY, DAY_PLAYED].map((id) =>
        prisma.battleSession.findUniqueOrThrow({ where: { id } }),
      ),
    );
    expect(toPlay.formationVersion).toBe(1);
    expect(played.formationVersion).toBe(0);
  });

  it('does nothing when the member is already in the Guild', async () => {
    await characters.moveToGuild(MEMBER_ID, GUILD_A, 'SIGN_IN');

    expect(await slotsOf(DAY_TO_PLAY)).toEqual({
      'team-1-pos-1': MEMBER_ID,
      'team-1-pos-2': MEMBER_ID,
    });
  });

  it('is the path an Admin takes in the members tab: PATCH guildId moves the member the same way', async () => {
    const { status } = await harness.send(
      ADMIN_A,
      'PATCH',
      `/characters/${MEMBER_ID}`,
      { guildId: GUILD_B },
    );

    expect(status).toBe(200);
    const row = await prisma.character.findUniqueOrThrow({
      where: { id: MEMBER_ID },
    });
    expect(row.guildId).toBe(GUILD_B);
    expect(row.capabilities).toEqual([]);
    expect(await slotsOf(DAY_TO_PLAY)).toEqual({ 'team-1-pos-2': null });
  });

  it('reads back the Guild and class role ids an Admin saved, for the sign-in', async () => {
    await guilds.updateDiscordConfig(GUILD_A, {
      roleId: ROLE_A,
      channels: {} as never,
      classChannels: {} as never,
    });
    await guilds.setClassRoles({
      ...Object.fromEntries(
        Object.values(GuildClass).map((guildClass) => [guildClass, null]),
      ),
      [GuildClass.HUYEN_CO]: ROLE_CLASS,
    } as never);

    await expect(guilds.roleMarks()).resolves.toEqual([
      { id: GUILD_A, discordRoleId: ROLE_A },
      { id: GUILD_B, discordRoleId: null },
    ]);
    await expect(guilds.classOfRole()).resolves.toEqual(
      new Map([[ROLE_CLASS, GuildClass.HUYEN_CO]]),
    );
  });

  it('creates a registered member in the Guild the role chose, linked to the Discord ID', async () => {
    await characters.register({
      guildId: GUILD_B,
      name: 'Mèo Mới',
      guildClass: GuildClass.THIET_Y,
      discordId: 'mv-discord-new',
      discordUsername: 'meomoi',
      discordAvatar: null,
    });

    const row = await prisma.character.findUniqueOrThrow({
      where: { discordId: 'mv-discord-new' },
    });
    expect(row).toMatchObject({
      guildId: GUILD_B,
      name: 'Mèo Mới',
      role: GuildRole.MEMBER,
      discordUsername: 'meomoi',
    });
    expect(row.lastLoginAt).not.toBeNull();
    await prisma.character.delete({ where: { id: row.id } });
  });

  it('refuses to register a Discord ID that already has a member', async () => {
    await expect(
      characters.register({
        guildId: GUILD_B,
        name: 'Trùng',
        guildClass: GuildClass.THIET_Y,
        discordId: ADMIN_A,
        discordUsername: 'trung',
        discordAvatar: null,
      }),
    ).rejects.toThrow(ConflictException);
  });
});

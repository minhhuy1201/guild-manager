import {
  GuildClass,
  GuildRole,
  TeamColor,
  TeamIcon,
} from '@guild/shared/enums';

import { vn } from '../__tests__/vn-date';
import { AttendanceModule } from '../modules/attendance/attendance.module';
import { TeamBuilderModule } from '../modules/team-builder/team-builder.module';
import {
  GUILD_A,
  GUILD_B,
  startIsolationApp,
  type IsolationApp,
} from './isolation-app';

/** A Wednesday: the open week is the one starting Monday 2026-07-20. */
const NOW = vn('2026-07-22T10:00');
const WEEK_START = vn('2026-07-20T00:00');

const ADMIN_A = 'tb-discord-admin-a';
const ADMIN_B = 'tb-discord-admin-b';
const MEMBER_A = 'tb-discord-member-a';

const ADMIN_A_ID = 'tb-admin-a';
const ADMIN_B_ID = 'tb-admin-b';
const MEMBER_A_ID = 'tb-member-a';
const MEMBER_B_ID = 'tb-member-b';

const SCRIM_A = 'tb-scrim-a';
const SCRIM_B = 'tb-scrim-b';

const SLOT_1 = 'team-1-pos-1';
const SLOT_2 = 'team-1-pos-2';
const SLOT_3 = 'team-1-pos-3';

const GUEST_A_ID = 'tb-guest-a';
const GUEST_B_ID = 'tb-guest-b';
const WAR_A = 'tb-war-a';

/** A Thursday scrim of the open week, open for attendance until 11:00 that day. */
const SCRIM = {
  dateTime: vn('2026-07-23T20:00'),
  deadline: vn('2026-07-23T11:00'),
  weekStart: WEEK_START,
  isGuildWar: false,
};

/**
 * Formation and team settings routes against a real PostgreSQL with two Guilds: a Guild's formation
 * only ever holds its own members, and saving one Guild's team names, colours and icons neither
 * deletes nor outdates the other's.
 */
describe('formations and team settings across Guilds (real Postgres)', () => {
  let harness: IsolationApp;
  let prisma: IsolationApp['prisma'];

  beforeAll(async () => {
    harness = await startIsolationApp(
      [TeamBuilderModule, AttendanceModule],
      NOW,
    );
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
          id: MEMBER_A_ID,
          name: 'Mèo Guild A',
          guildId: GUILD_A,
          discordId: MEMBER_A,
        },
        { ...base, id: MEMBER_B_ID, name: 'Mèo Guild B', guildId: GUILD_B },
      ],
    });
    await prisma.battleSession.createMany({
      data: [
        { ...SCRIM, id: SCRIM_A, guildId: GUILD_A },
        { ...SCRIM, id: SCRIM_B, guildId: GUILD_B },
      ],
    });
  });

  afterEach(cleanUp);

  /** Remove every row this suite writes and put both Guilds' team settings back to empty. */
  async function cleanUp(): Promise<void> {
    // Formations cascade with their battle day; Guild Wars are generated at read time.
    await prisma.battleSession.deleteMany({});
    await prisma.guest.deleteMany({ where: { id: { startsWith: 'tb-' } } });
    await prisma.character.deleteMany({
      where: { id: { startsWith: 'tb-' } },
    });
    await prisma.teamName.deleteMany({});
    await prisma.teamColorChoice.deleteMany({});
    await prisma.teamIconChoice.deleteMany({});
    await prisma.teamNameVersion.updateMany({ data: { version: 0 } });
  }

  /**
   * The occupants of a battle day's saved formation, as stored.
   * @param sessionId - Id of the battle day
   * @returns slotId → characterId of every occupied slot
   */
  async function storedSlots(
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

  describe('announcement links', () => {
    it('gives an actor of Guild A the role and Báo bận channel of Guild A, never of Guild B', async () => {
      const roleA = '100000000000000001';
      const roleB = '100000000000000002';
      const channelA = '200000000000000001';
      const channelB = '200000000000000002';
      await prisma.guild.update({
        where: { id: GUILD_A },
        data: { discordRoleId: roleA },
      });
      await prisma.guild.update({
        where: { id: GUILD_B },
        data: { discordRoleId: roleB },
      });
      await prisma.botChannel.createMany({
        data: [
          { guildId: GUILD_A, purpose: 'BAO_BAN', channelId: channelA },
          { guildId: GUILD_B, purpose: 'BAO_BAN', channelId: channelB },
        ],
      });

      try {
        const { status, json } = await harness.send(
          ADMIN_A,
          'GET',
          '/team-builder/announcement-links',
        );

        expect(status).toBe(200);
        expect(json).toEqual({ guildRoleId: roleA, baoBanChannelId: channelA });
      } finally {
        await prisma.botChannel.deleteMany({
          where: { channelId: { in: [channelA, channelB] } },
        });
        await prisma.guild.updateMany({ data: { discordRoleId: null } });
      }
    });
  });

  describe('formations', () => {
    it('saves only members of the active Guild into its formation', async () => {
      const { status, json } = await harness.send(
        ADMIN_A,
        'PUT',
        `/team-builder/formations/${SCRIM_A}`,
        {
          matches: [
            {
              slots: { [SLOT_1]: MEMBER_A_ID, [SLOT_2]: MEMBER_B_ID },
              notes: {},
            },
          ],
          version: 0,
        },
      );

      expect(status).toBe(200);
      expect((json as { matches: unknown[] }).matches).toEqual([
        { slots: { [SLOT_1]: MEMBER_A_ID }, notes: {} },
      ]);
      expect(await storedSlots(SCRIM_A)).toEqual({ [SLOT_1]: MEMBER_A_ID });
    });

    it('answers 404 to saving a Guild B day and leaves it empty', async () => {
      const { status } = await harness.send(
        ADMIN_A,
        'PUT',
        `/team-builder/formations/${SCRIM_B}`,
        {
          matches: [{ slots: { [SLOT_1]: MEMBER_A_ID }, notes: {} }],
          version: 0,
        },
      );

      expect(status).toBe(404);
      expect(await storedSlots(SCRIM_B)).toEqual({});
    });

    it('lists only the active Guild’s days on the formation screen', async () => {
      const { json } = await harness.send(
        ADMIN_A,
        'GET',
        '/team-builder/formations',
      );

      expect(
        (json as { sessionId: string }[])
          .map((day) => day.sessionId)
          .sort((a, b) => a.localeCompare(b)),
      ).toEqual(['gw-giang-ho-2026-07-20', SCRIM_A]);
    });

    it('a member answering "Không" leaves their own Guild’s formation and bumps its version', async () => {
      await harness.send(
        ADMIN_A,
        'PUT',
        `/team-builder/formations/${SCRIM_A}`,
        {
          matches: [{ slots: { [SLOT_1]: MEMBER_A_ID }, notes: {} }],
          version: 0,
        },
      );

      const { status } = await harness.send(MEMBER_A, 'POST', '/attendance', {
        characterId: MEMBER_A_ID,
        sessionId: SCRIM_A,
        isPresent: false,
      });

      expect(status).toBe(201);
      expect(await storedSlots(SCRIM_A)).toEqual({});
      const day = await prisma.battleSession.findUniqueOrThrow({
        where: { id: SCRIM_A },
      });
      expect(day.formationVersion).toBe(2);
    });
  });

  describe('Guests in formations', () => {
    beforeEach(async () => {
      const base = { guildClass: GuildClass.TO_VAN };
      await prisma.guest.createMany({
        data: [
          {
            ...base,
            id: GUEST_A_ID,
            guildId: GUILD_A,
            name: 'Khách A',
            nameKey: 'khách a',
          },
          {
            ...base,
            id: GUEST_B_ID,
            guildId: GUILD_B,
            name: 'Khách B',
            nameKey: 'khách b',
          },
        ],
      });
    });

    /**
     * Save one match of a battle day as Admin A.
     * @param sessionId - Id of the battle day
     * @param match - The match's slots and notes
     * @returns The status and the body
     */
    function saveMatch(
      sessionId: string,
      match: { slots: Record<string, string>; notes: Record<string, string> },
    ): ReturnType<IsolationApp['send']> {
      return harness.send(
        ADMIN_A,
        'PUT',
        `/team-builder/formations/${sessionId}`,
        { matches: [match], version: 0 },
      );
    }

    it('saves and reads back a scrim with a Guest of the active Guild, dropping any other Guest', async () => {
      const { status, json } = await saveMatch(SCRIM_A, {
        slots: {
          [SLOT_1]: MEMBER_A_ID,
          [SLOT_2]: `guest:${GUEST_A_ID}`,
          [SLOT_3]: `guest:${GUEST_B_ID}`,
          'team-1-pos-4': 'guest:tb-guest-unknown',
        },
        notes: { [SLOT_3]: 'mượn bang bạn' },
      });

      const saved = {
        slots: { [SLOT_1]: MEMBER_A_ID, [SLOT_2]: `guest:${GUEST_A_ID}` },
        notes: { [SLOT_3]: 'mượn bang bạn' },
      };
      expect(status).toBe(200);
      expect((json as { matches: unknown[] }).matches).toEqual([saved]);

      const read = await harness.send(
        ADMIN_A,
        'GET',
        '/team-builder/formations',
      );
      const day = (
        read.json as { sessionId: string; matches: unknown[] }[]
      ).find((formation) => formation.sessionId === SCRIM_A);
      expect(day?.matches).toEqual([saved]);
    });

    it('refuses a Guild War formation holding a Guest and writes nothing', async () => {
      await prisma.battleSession.create({
        data: { ...SCRIM, id: WAR_A, guildId: GUILD_A, isGuildWar: true },
      });

      const { status, json } = await saveMatch(WAR_A, {
        slots: { [SLOT_1]: MEMBER_A_ID, [SLOT_2]: `guest:${GUEST_A_ID}` },
        notes: {},
      });

      expect(status).toBe(400);
      expect((json as { message: string }).message).toMatch(/Khách/);
      expect(await storedSlots(WAR_A)).toEqual({});
      const day = await prisma.battleSession.findUniqueOrThrow({
        where: { id: WAR_A },
      });
      expect(day.formationVersion).toBe(0);
    });

    it('deleting a Guest empties their slots, keeps the notes and leaves the version alone', async () => {
      await saveMatch(SCRIM_A, {
        slots: {
          [SLOT_1]: `guest:${GUEST_A_ID}`,
          [SLOT_2]: `guest:${GUEST_A_ID}`,
          [SLOT_3]: MEMBER_A_ID,
        },
        notes: { [SLOT_2]: 'giữ buồng' },
      });

      const { status } = await harness.send(
        ADMIN_A,
        'DELETE',
        `/team-builder/guests/${GUEST_A_ID}`,
      );

      expect(status).toBe(204);
      const rows = await prisma.formationSlot.findMany({
        where: { match: { sessionId: SCRIM_A } },
        select: { slotId: true, characterId: true, guestId: true, note: true },
        orderBy: { slotId: 'asc' },
      });
      expect(rows).toEqual([
        { slotId: SLOT_2, characterId: null, guestId: null, note: 'giữ buồng' },
        { slotId: SLOT_3, characterId: MEMBER_A_ID, guestId: null, note: null },
      ]);
      const day = await prisma.battleSession.findUniqueOrThrow({
        where: { id: SCRIM_A },
      });
      expect(day.formationVersion).toBe(1);
    });
  });

  describe('team settings', () => {
    const SETTINGS_A = {
      names: { '1': 'Thủ nhà A' },
      colors: { '1': TeamColor.RED },
      icons: { '1': TeamIcon.CASTLE },
    };
    const SETTINGS_B = {
      names: { '2': 'Xung kích B' },
      colors: { '2': TeamColor.SKY },
      icons: { '2': TeamIcon.EYE },
    };

    it('saving one Guild’s settings keeps the other’s rows and version', async () => {
      const savedB = await harness.send(
        ADMIN_B,
        'PUT',
        '/team-builder/team-settings',
        { ...SETTINGS_B, version: 0 },
      );
      const savedA = await harness.send(
        ADMIN_A,
        'PUT',
        '/team-builder/team-settings',
        { ...SETTINGS_A, version: 0 },
      );

      expect(savedB.status).toBe(200);
      expect(savedA.status).toBe(200);
      const a = await harness.send(
        ADMIN_A,
        'GET',
        '/team-builder/team-settings',
      );
      const b = await harness.send(
        ADMIN_B,
        'GET',
        '/team-builder/team-settings',
      );
      expect(a.json).toEqual({ ...SETTINGS_A, version: 1 });
      expect(b.json).toEqual({ ...SETTINGS_B, version: 1 });
    });

    it('a save based on the other Guild’s newer version is refused only by its own version', async () => {
      await harness.send(ADMIN_B, 'PUT', '/team-builder/team-settings', {
        ...SETTINGS_B,
        version: 0,
      });
      await harness.send(ADMIN_B, 'PUT', '/team-builder/team-settings', {
        ...SETTINGS_B,
        version: 1,
      });

      const stale = await harness.send(
        ADMIN_A,
        'PUT',
        '/team-builder/team-settings',
        { ...SETTINGS_A, version: 2 },
      );

      expect(stale.status).toBe(412);
    });

    it('gives the tactics map only the active Guild’s team colours', async () => {
      await harness.send(ADMIN_B, 'PUT', '/team-builder/team-settings', {
        ...SETTINGS_B,
        version: 0,
      });

      const { json } = await harness.send(
        MEMBER_A,
        'GET',
        '/team-builder/team-colors',
      );

      expect(json).toEqual({});
    });
  });
});

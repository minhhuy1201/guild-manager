import { GuildClass, GuildRole } from '@guild/shared/enums';

import { vn } from '../__tests__/vn-date';
import { AttendanceModule } from '../modules/attendance/attendance.module';
import { BattleSessionsModule } from '../modules/battle-sessions/battle-sessions.module';
import {
  GUILD_A,
  GUILD_B,
  startIsolationApp,
  type IsolationApp,
} from './isolation-app';

/** A Wednesday: the open week is the one starting Monday 2026-07-20. */
const NOW = vn('2026-07-22T10:00');
const WEEK_START = vn('2026-07-20T00:00');

const ADMIN_A = 'sch-discord-admin-a';
const MEMBER_A = 'sch-discord-member-a';
const MEMBER_B = 'sch-discord-member-b';

const ADMIN_A_ID = 'sch-admin-a';
const MEMBER_A_ID = 'sch-member-a';
const MEMBER_B_ID = 'sch-member-b';

const SCRIM_A = 'sch-scrim-a';
const SCRIM_B = 'sch-scrim-b';
const CLOSED_B = 'sch-closed-b';
const OPPONENT_B = 'Bang Đối Thủ B';

const LEAVE_A = 'sch-leave-a';
const LEAVE_B = 'sch-leave-b';

/** A Thursday scrim of the open week, open for attendance until 11:00 that day. */
const SCRIM = {
  dateTime: vn('2026-07-23T20:00'),
  deadline: vn('2026-07-23T11:00'),
  weekStart: WEEK_START,
  isGuildWar: false,
};

/** A leave covering the scrim's day, filed in time by the member themselves. */
const LEAVE = {
  startDate: new Date('2026-07-23T00:00:00Z'),
  endDate: new Date('2026-07-23T00:00:00Z'),
  createdAt: vn('2026-07-21T09:00'),
  createdByAdmin: false,
  cancelledByAdmin: false,
};

/**
 * Schedule, attendance, leave and Auto-attend routes against a real PostgreSQL with two Guilds: an
 * actor of Guild A must never read, write or reach a battle day, a member, a leave or an implied
 * answer of Guild B, and every id of Guild B answers 404 with the row left untouched.
 */
describe('schedule and attendance across Guilds (real Postgres)', () => {
  let harness: IsolationApp;
  let prisma: IsolationApp['prisma'];

  beforeAll(async () => {
    harness = await startIsolationApp(
      [BattleSessionsModule, AttendanceModule],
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
          id: MEMBER_A_ID,
          name: 'Mèo Guild A',
          guildId: GUILD_A,
          discordId: MEMBER_A,
        },
        {
          ...base,
          id: MEMBER_B_ID,
          name: 'Mèo Guild B',
          guildId: GUILD_B,
          discordId: MEMBER_B,
        },
      ],
    });
    await prisma.battleSession.createMany({
      data: [
        { ...SCRIM, id: SCRIM_A, guildId: GUILD_A },
        { ...SCRIM, id: SCRIM_B, guildId: GUILD_B, opponent: OPPONENT_B },
        {
          ...SCRIM,
          id: CLOSED_B,
          guildId: GUILD_B,
          attendanceClosedAt: vn('2026-07-22T08:00'),
        },
      ],
    });
    await prisma.attendanceRecord.create({
      data: { characterId: MEMBER_B_ID, sessionId: SCRIM_B, isPresent: true },
    });
    await prisma.leave.createMany({
      data: [
        { ...LEAVE, id: LEAVE_A, characterId: MEMBER_A_ID },
        { ...LEAVE, id: LEAVE_B, characterId: MEMBER_B_ID },
      ],
    });
    // Member B's standing "Có" must not reach Guild A's days.
    await prisma.autoAttendPeriod.create({
      data: { characterId: MEMBER_B_ID, enabledAt: vn('2026-07-01T00:00') },
    });
  });

  afterEach(cleanUp);

  /** Remove every row this suite writes; Guild Wars are generated at read time, so all of them go. */
  async function cleanUp(): Promise<void> {
    await prisma.battleSession.deleteMany({});
    // Attendance, leaves and Auto-attend periods cascade with their member.
    await prisma.character.deleteMany({
      where: { id: { startsWith: 'sch-' } },
    });
  }

  describe('battle days', () => {
    it('lists only the active Guild’s days and gives each Guild its own Guild War', async () => {
      const a = await harness.send(MEMBER_A, 'GET', '/battle-sessions');
      const b = await harness.send(MEMBER_B, 'GET', '/battle-sessions');

      const idsA = (a.json as { id: string }[]).map((s) => s.id);
      const idsB = (b.json as { id: string }[]).map((s) => s.id);
      expect(idsA.sort((a, b) => a.localeCompare(b))).toEqual([
        'gw-giang-ho-2026-07-20',
        SCRIM_A,
      ]);
      expect(idsB.sort((a, b) => a.localeCompare(b))).toEqual([
        'gw-lon-ton-2026-07-20',
        CLOSED_B,
        SCRIM_B,
      ]);
      const wars = await prisma.battleSession.findMany({
        where: { isGuildWar: true },
        select: { id: true, guildId: true, deadline: true, matchCount: true },
        orderBy: { id: 'asc' },
      });
      expect(wars.map((war) => [war.id, war.guildId])).toEqual([
        ['gw-giang-ho-2026-07-20', GUILD_A],
        ['gw-lon-ton-2026-07-20', GUILD_B],
      ]);
      // Same rules for both Guilds: one deadline and one match count per week.
      expect(wars[0].deadline).toEqual(wars[1].deadline);
      expect(wars[0].matchCount).toBe(wars[1].matchCount);
    });

    it('creates a scrim in the active Guild', async () => {
      const { status, json } = await harness.send(
        ADMIN_A,
        'POST',
        '/battle-sessions',
        {
          dateTime: vn('2026-07-24T20:00').toISOString(),
          deadline: vn('2026-07-24T11:00').toISOString(),
          matchCount: 1,
          opponent: 'Bang Mới',
        },
      );

      expect(status).toBe(201);
      const row = await prisma.battleSession.findUnique({
        where: { id: (json as { id: string }).id },
      });
      expect(row?.guildId).toBe(GUILD_A);
    });

    it('answers 404 to an edit of a Guild B day and leaves it alone', async () => {
      const { status } = await harness.send(
        ADMIN_A,
        'PATCH',
        `/battle-sessions/${SCRIM_B}`,
        { opponent: 'Bị Sửa' },
      );

      expect(status).toBe(404);
      const row = await prisma.battleSession.findUnique({
        where: { id: SCRIM_B },
      });
      expect(row?.opponent).toBe(OPPONENT_B);
    });

    it('answers 404 to a delete of a Guild B day and keeps it', async () => {
      const { status } = await harness.send(
        ADMIN_A,
        'DELETE',
        `/battle-sessions/${SCRIM_B}`,
      );

      expect(status).toBe(404);
      expect(
        await prisma.battleSession.findUnique({ where: { id: SCRIM_B } }),
      ).not.toBeNull();
    });

    it('answers 404 to reopening a Guild B day and keeps it closed', async () => {
      const { status } = await harness.send(
        ADMIN_A,
        'POST',
        `/battle-sessions/${CLOSED_B}/reopen-attendance`,
      );

      expect(status).toBe(404);
      const row = await prisma.battleSession.findUnique({
        where: { id: CLOSED_B },
      });
      expect(row?.attendanceClosedAt).not.toBeNull();
    });
  });

  describe('attendance', () => {
    it('lists only the active Guild’s members', async () => {
      const { json } = await harness.send(
        MEMBER_A,
        'GET',
        '/attendance/characters',
      );

      const ids = (json as { id: string }[]).map((c) => c.id);
      expect(ids).toContain(MEMBER_A_ID);
      expect(ids).not.toContain(MEMBER_B_ID);
    });

    it('reads no answer, leave or Auto-attend of Guild B into Guild A’s week', async () => {
      const { status, json } = await harness.send(
        MEMBER_A,
        'GET',
        '/attendance/records',
      );

      const records = json as {
        characterId: string;
        sessionId: string;
        source?: string;
      }[];
      expect(status).toBe(200);
      // Control: member A's own leave does cover Guild A's scrim.
      expect(records).toContainEqual(
        expect.objectContaining({
          characterId: MEMBER_A_ID,
          sessionId: SCRIM_A,
          source: 'leave',
        }),
      );
      expect(records.map((r) => r.characterId)).not.toContain(MEMBER_B_ID);
      expect(records.map((r) => r.sessionId)).not.toContain(SCRIM_B);
    });

    it('marks a member of the active Guild on its own day (control)', async () => {
      const { status } = await harness.send(ADMIN_A, 'POST', '/attendance', {
        characterId: MEMBER_A_ID,
        sessionId: SCRIM_A,
        isPresent: true,
      });

      expect(status).toBe(201);
    });

    it.each([
      ['an admin, own member on a Guild B day', ADMIN_A, MEMBER_A_ID, SCRIM_B],
      [
        'an admin, a Guild B member on an own day',
        ADMIN_A,
        MEMBER_B_ID,
        SCRIM_A,
      ],
      ['a member, themselves on a Guild B day', MEMBER_A, MEMBER_A_ID, SCRIM_B],
    ])(
      'answers 404 to marking across Guilds: %s',
      async (_label, actor, characterId, sessionId) => {
        const { status } = await harness.send(actor, 'POST', '/attendance', {
          characterId,
          sessionId,
          isPresent: false,
        });

        expect(status).toBe(404);
        expect(
          await prisma.attendanceRecord.findUnique({
            where: { characterId_sessionId: { characterId, sessionId } },
          }),
        ).toBeNull();
      },
    );
  });

  describe('leaves', () => {
    it('lists only the leaves of the active Guild’s members', async () => {
      const { json } = await harness.send(MEMBER_A, 'GET', '/leaves');

      expect((json as { id: string }[]).map((l) => l.id)).toEqual([LEAVE_A]);
    });

    it('answers 404 to cancelling a Guild B leave and keeps it active', async () => {
      const { status } = await harness.send(
        ADMIN_A,
        'POST',
        `/leaves/${LEAVE_B}/cancel`,
      );

      expect(status).toBe(404);
      const row = await prisma.leave.findUnique({ where: { id: LEAVE_B } });
      expect(row?.cancelledAt).toBeNull();
    });

    it('answers 404 to a leave filed for a Guild B member', async () => {
      const { status } = await harness.send(ADMIN_A, 'POST', '/leaves', {
        characterId: MEMBER_B_ID,
        startDate: '2026-07-24',
        endDate: '2026-07-24',
      });

      expect(status).toBe(404);
      expect(
        await prisma.leave.count({ where: { characterId: MEMBER_B_ID } }),
      ).toBe(1);
    });

    it('clears answers on the member’s own Guild’s days only', async () => {
      await prisma.leave.delete({ where: { id: LEAVE_B } });
      // Member B answered on Guild A's day before moving to Guild B; that answer stays with the day.
      await prisma.attendanceRecord.create({
        data: { characterId: MEMBER_B_ID, sessionId: SCRIM_A, isPresent: true },
      });

      const { status } = await harness.send(MEMBER_B, 'POST', '/leaves', {
        characterId: MEMBER_B_ID,
        startDate: '2026-07-23',
        endDate: '2026-07-23',
      });

      expect(status).toBe(201);
      const answers = await prisma.attendanceRecord.findMany({
        where: { characterId: MEMBER_B_ID },
        select: { sessionId: true },
      });
      expect(answers.map((answer) => answer.sessionId)).toEqual([SCRIM_A]);
    });
  });
});

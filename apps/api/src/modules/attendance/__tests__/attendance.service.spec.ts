import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { GuildClass, GuildRole } from '@guild/shared/enums';

import { FixedClock, TOKEN_TYPE, type RequestActor } from '../../../common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { BattleSessionsService } from '../../battle-sessions/battle-sessions.public';
import { CharactersService } from '../../characters/characters.public';
import { LeaveService } from '../leave.service';
import { AutoAttendService } from '../auto-attend.service';
import { TeamBuilderService } from '../../team-builder/team-builder.public';
import { isAttendanceClosed } from '../../battle-sessions/battle-sessions.public';
import { AttendanceService } from '../attendance.service';
import { vn } from '../../../__tests__/vn-date';

/** The active Guild every call in this spec acts in. */
const GUILD = 'giang-ho';

// Wednesday — the Saturday Guild War is still open, the Tuesday session is past 10:00 and locked.
const WEDNESDAY = vn('2026-07-22T12:00');
const CHARACTER_ID = 'char-1';

/** Character row of the signed-in user, as `findById` returns it. */
const OWN_ROW = {
  id: CHARACTER_ID,
  name: 'Huy',
  guildClass: GuildClass.THIET_Y,
};

/** Someone else's character — used to test marking on their behalf. */
const OTHER_CHARACTER_ID = 'char-2';

/** Signed-in admin — may fix past-deadline sessions and mark for others. */
const ADMIN: RequestActor = {
  sub: '999888777666555444',
  role: GuildRole.ADMIN,
  type: TOKEN_TYPE.access,
  capabilities: [],
  grantedCommands: [],
};

/** Signed-in member, bound to CHARACTER_ID. */
const MEMBER: RequestActor = {
  sub: '123456789012345678',
  role: GuildRole.MEMBER,
  type: TOKEN_TYPE.access,
  capabilities: [],
  grantedCommands: [],
};

/** Session ids in the fake schedule, keyed by label for readability. */
const SESSION_IDS: Record<string, string> = {
  'Thứ 3 · 20:30': 'session-tue',
  'Thứ 7 · Bang Chiến': 'session-sat',
};

/** The open week's schedule as BattleSessionsService returns it. */
const SESSIONS = [
  {
    id: 'session-tue',
    label: 'Thứ 3 · 20:30',
    dateTime: vn('2026-07-21T20:30').toISOString(),
    deadline: vn('2026-07-21T10:00').toISOString(),
    isGuildWar: false,
    opponent: 'Hắc Long Đường',
    weekStart: vn('2026-07-20T00:00').toISOString(),
    attendanceCount: 0,
    matchCount: 2,
    formationMatchCount: 0,
  },
  {
    id: 'session-sat',
    label: 'Thứ 7 · Bang Chiến',
    dateTime: vn('2026-07-25T20:00').toISOString(),
    deadline: vn('2026-07-24T12:00').toISOString(),
    isGuildWar: true,
    opponent: null,
    weekStart: vn('2026-07-20T00:00').toISOString(),
    attendanceCount: 0,
    matchCount: 2,
    formationMatchCount: 0,
  },
];

/** The same two sessions, as the coverage rule reads them. */
const COVERAGE = SESSIONS.map((session) => ({
  id: session.id,
  dateTime: new Date(session.dateTime),
  deadline: new Date(session.deadline),
  attendanceClosedAt: null,
}));

/** A leave of CHARACTER_ID covering the whole fake week, filed well before any deadline. */
const WEEK_LEAVE = {
  id: 'leave-1',
  characterId: CHARACTER_ID,
  startDate: '2026-07-20',
  endDate: '2026-07-26',
  reason: 'du lịch',
  createdAt: vn('2026-07-19T09:00'),
  createdByAdmin: false,
  cancelledAt: null,
  cancelledByAdmin: false,
};

/** An Auto-attend period of CHARACTER_ID turned on before any deadline of the fake week. */
const WEEK_AUTO_ATTEND = {
  id: 'auto-1',
  characterId: CHARACTER_ID,
  enabledAt: vn('2026-07-19T09:00'),
  disabledAt: null,
};

describe('AttendanceService', () => {
  let service: AttendanceService;
  /** Build the service with a fixed clock — a few tests need a moment other than WEDNESDAY. */
  let makeService: (now: Date) => AttendanceService;
  let prisma: {
    $transaction: jest.Mock;
    attendanceRecord: {
      upsert: jest.Mock;
      findMany: jest.Mock;
      groupBy: jest.Mock;
    };
  };
  let battleSessions: {
    listByWeek: jest.Mock;
    findById: jest.Mock;
    getActiveWeek: jest.Mock;
    readCoverageByIds: jest.Mock;
  };
  let characters: {
    listRowsInGuild: jest.Mock;
    exists: jest.Mock;
    findByDiscordId: jest.Mock;
    findById: jest.Mock;
  };
  let teamBuilder: { releaseCharacterFromSession: jest.Mock };
  let leaves: { windowsForSessions: jest.Mock };
  let autoAttend: { windowsForSessions: jest.Mock };

  /**
   * Make `findById` return the fake schedule with its closing flag built by the real rule.
   *
   * It calls `isAttendanceClosed` rather than comparing the deadline itself: the rule has two ways
   * in - the deadline passing, and an admin announcing the line-up - and a hand-written comparison
   * here silently dropped the second one, leaving that half of the rule untested.
   *
   * @param now - Moment the flag is computed at
   * @param closedByHand - Per session id, when an admin announced the line-up. Omitted = nobody did
   */
  const stubSchedule = (
    now: Date,
    closedByHand: Record<string, Date> = {},
  ): void => {
    battleSessions.findById.mockImplementation(
      (guildId: string, id: string) => {
        const found = SESSIONS.find((item) => item.id === id);
        // A day of another Guild reads as missing, as the real query does.
        if (guildId !== GUILD) return Promise.resolve(null);

        return Promise.resolve(
          found
            ? {
                ...found,
                isAttendanceClosed: isAttendanceClosed(
                  new Date(found.deadline),
                  closedByHand[found.id] ?? null,
                  now,
                ),
              }
            : null,
        );
      },
    );
  };

  beforeEach(() => {
    makeService = (now: Date) =>
      new AttendanceService(
        prisma as unknown as PrismaService,
        battleSessions as unknown as BattleSessionsService,
        characters as unknown as CharactersService,
        teamBuilder as unknown as TeamBuilderService,
        leaves as unknown as LeaveService,
        autoAttend as unknown as AutoAttendService,
        new FixedClock(now),
      );

    prisma = {
      attendanceRecord: {
        upsert: jest.fn().mockImplementation(
          (args: {
            create: { characterId: string; sessionId: string };
            update: {
              isPresent: boolean;
              markedAt: Date;
              reason: string | null;
            };
          }) =>
            Promise.resolve({
              characterId: args.create.characterId,
              sessionId: args.create.sessionId,
              isPresent: args.update.isPresent,
              markedAt: args.update.markedAt,
              reason: args.update.reason,
            }),
        ),
        findMany: jest.fn().mockResolvedValue([]),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      // An interactive transaction hands the callback a client and rolls back when it throws; the
      // double runs the callback and lets the rejection through, which is the observable half.
      $transaction: jest.fn((run: (client: unknown) => unknown) => run(prisma)),
    };

    battleSessions = {
      listByWeek: jest.fn().mockResolvedValue(SESSIONS),
      findById: jest.fn(),
      getActiveWeek: jest.fn().mockReturnValue(vn('2026-07-20T00:00')),
      readCoverageByIds: jest.fn().mockResolvedValue(COVERAGE),
    };

    leaves = { windowsForSessions: jest.fn().mockResolvedValue([]) };
    autoAttend = { windowsForSessions: jest.fn().mockResolvedValue([]) };

    characters = {
      listRowsInGuild: jest.fn().mockResolvedValue([]),
      exists: jest.fn().mockResolvedValue(true),
      findByDiscordId: jest
        .fn()
        .mockResolvedValue({ id: CHARACTER_ID, role: GuildRole.MEMBER }),
      findById: jest.fn().mockResolvedValue(OWN_ROW),
    };

    teamBuilder = {
      releaseCharacterFromSession: jest.fn().mockResolvedValue(0),
    };

    stubSchedule(WEDNESDAY);
    service = makeService(WEDNESDAY);
  });

  describe('mark', () => {
    it('ghi nhận điểm danh khi còn hạn', async () => {
      const record = await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
          isPresent: true,
        },
        MEMBER,
      );

      expect(record).toEqual({
        characterId: CHARACTER_ID,
        sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
        isPresent: true,
        markedAt: WEDNESDAY.toISOString(),
        reason: null,
        source: 'answer',
      });
    });

    it('cho đổi Có ⇄ Không khi còn hạn (upsert theo cặp nhân vật + trận)', async () => {
      await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
          isPresent: true,
        },
        MEMBER,
      );
      const changed = await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
          isPresent: false,
        },
        MEMBER,
      );

      expect(changed.isPresent).toBe(false);
      expect(prisma.attendanceRecord.upsert).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: {
            characterId_sessionId: {
              characterId: CHARACTER_ID,
              sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
            },
          },
        }),
      );
    });

    it('trả lời "Không" thì gỡ luôn khỏi đội hình của ngày đó', async () => {
      await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
          isPresent: false,
        },
        MEMBER,
      );

      // The session itself is handed over, not its id: `mark` has already read it, and the team
      // builder reading it a second time cost a round trip inside Discord's 3-second window.
      expect(teamBuilder.releaseCharacterFromSession).toHaveBeenCalledWith(
        expect.objectContaining({ id: SESSION_IDS['Thứ 7 · Bang Chiến'] }),
        CHARACTER_ID,
        // The transaction client, so the record and the formation land or fail together.
        prisma,
      );
    });

    it('chỉ đọc ngày đánh một lần cho cả việc kiểm tra lẫn việc gỡ đội hình', async () => {
      await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
          isPresent: false,
        },
        MEMBER,
      );

      expect(battleSessions.findById).toHaveBeenCalledTimes(1);
    });

    it('trả lời "Có" thì không đụng vào đội hình', async () => {
      await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
          isPresent: true,
        },
        MEMBER,
      );

      expect(teamBuilder.releaseCharacterFromSession).not.toHaveBeenCalled();
    });

    it('từ chối nhân vật của bang khác như không tồn tại', async () => {
      characters.exists.mockImplementation((guildId: string) =>
        Promise.resolve(guildId !== GUILD),
      );

      await expect(
        service.mark(
          GUILD,
          {
            characterId: CHARACTER_ID,
            sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
            isPresent: true,
          },
          ADMIN,
        ),
      ).rejects.toThrow(NotFoundException);
      expect(characters.exists).toHaveBeenCalledWith(GUILD, CHARACTER_ID);
      expect(prisma.attendanceRecord.upsert).not.toHaveBeenCalled();
    });

    it('từ chối ngày đánh của bang khác như không tồn tại, kể cả quản trị viên', async () => {
      await expect(
        service.mark(
          'lon-ton',
          {
            characterId: CHARACTER_ID,
            sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
            isPresent: true,
          },
          ADMIN,
        ),
      ).rejects.toThrow('Không tìm thấy ngày đánh.');
      expect(prisma.attendanceRecord.upsert).not.toHaveBeenCalled();
    });

    it('từ chối khi không có nhân vật', async () => {
      characters.exists.mockResolvedValue(false);

      await expect(
        service.mark(
          GUILD,
          {
            characterId: 'khong-ton-tai',
            sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
            isPresent: true,
          },
          MEMBER,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('từ chối khi trận không còn tồn tại', async () => {
      await expect(
        service.mark(
          GUILD,
          {
            characterId: CHARACTER_ID,
            sessionId: 'session-da-xoa',
            isPresent: true,
          },
          MEMBER,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('khóa trận đã quá hạn — Thứ 4 thì trận Thứ 3 không sửa được nữa', async () => {
      await expect(
        service.mark(
          GUILD,
          {
            characterId: CHARACTER_ID,
            sessionId: SESSION_IDS['Thứ 3 · 20:30'],
            isPresent: true,
          },
          MEMBER,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('đã gửi đội hình thì member không điểm danh lại được, dù hạn chưa tới', async () => {
      // The main case for locking the form once Discord has it: a Saturday match closes at 12:00 on
      // Friday, so the deadline has not passed, but the line-up is already in the channel -
      // changing an answer now breaks the very list that was just posted.
      const sessionId = SESSION_IDS['Thứ 7 · Bang Chiến'];
      battleSessions.findById.mockResolvedValue({
        ...SESSIONS.find((item) => item.id === sessionId),
        isAttendanceClosed: true,
      });

      await expect(
        service.mark(
          GUILD,
          { characterId: CHARACTER_ID, sessionId, isPresent: true },
          MEMBER,
        ),
      ).rejects.toThrow(ConflictException);
      expect(prisma.attendanceRecord.upsert).not.toHaveBeenCalled();
    });

    it('đã gửi đội hình thì quản trị viên vẫn sửa được', async () => {
      // A last-minute change still has to be possible - but through an admin, not by everyone
      // editing their own answer.
      const sessionId = SESSION_IDS['Thứ 7 · Bang Chiến'];
      battleSessions.findById.mockResolvedValue({
        ...SESSIONS.find((item) => item.id === sessionId),
        isAttendanceClosed: true,
      });

      const record = await service.mark(
        GUILD,
        { characterId: CHARACTER_ID, sessionId, isPresent: true },
        ADMIN,
      );

      expect(record.isPresent).toBe(true);
    });

    it('quản trị viên điểm danh hộ được', async () => {
      const record = await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
          isPresent: true,
        },
        ADMIN,
      );

      expect(record.isPresent).toBe(true);
      expect(prisma.attendanceRecord.upsert).toHaveBeenCalled();
    });

    it('quản trị viên sửa được cả trận đã quá hạn', async () => {
      const record = await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SESSION_IDS['Thứ 3 · 20:30'],
          isPresent: false,
        },
        ADMIN,
      );

      expect(record.isPresent).toBe(false);
      expect(record.sessionId).toBe(SESSION_IDS['Thứ 3 · 20:30']);
    });

    it('sau 12:00 Thứ 6 thì khóa cả Guild War Thứ 7', async () => {
      const justPastDeadline = vn('2026-07-24T12:01');
      stubSchedule(justPastDeadline);

      await expect(
        makeService(justPastDeadline).mark(
          GUILD,
          {
            characterId: CHARACTER_ID,
            sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
            isPresent: true,
          },
          MEMBER,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('công bố đội hình là khoá ngày đó, dù hạn chót còn ở phía trước', async () => {
      // The Saturday Guild War closes at 12:00 Friday; WEDNESDAY is well before that, so the only
      // thing shutting the day is the admin having announced the line-up.
      stubSchedule(WEDNESDAY, {
        [SESSION_IDS['Thứ 7 · Bang Chiến']]: vn('2026-07-22T09:00'),
      });

      await expect(
        service.mark(
          GUILD,
          {
            characterId: CHARACTER_ID,
            sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
            isPresent: true,
          },
          MEMBER,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('quản trị viên vẫn sửa được ngày đã công bố đội hình', async () => {
      stubSchedule(WEDNESDAY, {
        [SESSION_IDS['Thứ 7 · Bang Chiến']]: vn('2026-07-22T09:00'),
      });

      const record = await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
          isPresent: false,
        },
        ADMIN,
      );

      expect(record.isPresent).toBe(false);
      expect(record.sessionId).toBe(SESSION_IDS['Thứ 7 · Bang Chiến']);
    });

    it('quyết định theo cờ của lịch đánh, không tự tính lại từ hạn chót', async () => {
      // The schedule says "not past deadline" while the deadline itself is in the past. These two
      // can only diverge with two clocks — exactly what the old code created. With a single place
      // evaluating the rule the flag wins, so the entry must go through.
      battleSessions.findById.mockResolvedValue({
        ...SESSIONS[0],
        isAttendanceClosed: false,
        canReopenAttendance: false,
      });

      const record = await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SESSION_IDS['Thứ 3 · 20:30'],
          isPresent: true,
        },
        MEMBER,
      );

      expect(record.isPresent).toBe(true);
    });
  });

  describe('ghi "Không" và gỡ khỏi đội hình', () => {
    it('cả hai nằm trong một transaction', async () => {
      await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
          isPresent: false,
        },
        MEMBER,
      );

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      // The release writes through the client the transaction handed out, not a second connection
      // looking at another moment.
      const [, , client] = teamBuilder.releaseCharacterFromSession.mock
        .calls[0] as [unknown, string, unknown];
      expect(client).toBe(prisma);
    });

    it('bước gỡ đội hình hỏng thì câu trả lời "Không" không được commit', async () => {
      // This used to be two separate round trips: when the second statement failed the request
      // answered 500 with the record already committed, and that person was still in the line-up -
      // exactly the state the comment just above says must never exist.
      teamBuilder.releaseCharacterFromSession.mockRejectedValue(
        new Error('mất kết nối'),
      );

      await expect(
        service.mark(
          GUILD,
          {
            characterId: CHARACTER_ID,
            sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
            isPresent: false,
          },
          MEMBER,
        ),
      ).rejects.toThrow('mất kết nối');
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });
  });

  describe('lý do vắng', () => {
    const SATURDAY = SESSION_IDS['Thứ 7 · Bang Chiến'];

    it('lưu lý do khi trả lời "Không"', async () => {
      const record = await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SATURDAY,
          isPresent: false,
          reason: 'Bận đi công tác',
        },
        MEMBER,
      );

      expect(record.reason).toBe('Bận đi công tác');
    });

    it('bỏ lý do khi trả lời "Có", dù body có gửi', async () => {
      const record = await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SATURDAY,
          isPresent: true,
          reason: 'Bận đi công tác',
        },
        MEMBER,
      );

      expect(record.reason).toBeNull();
    });

    it('lý do rỗng và không gửi lý do đều thành null', async () => {
      const empty = await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SATURDAY,
          isPresent: false,
          reason: '',
        },
        MEMBER,
      );
      const missing = await service.mark(
        GUILD,
        { characterId: CHARACTER_ID, sessionId: SATURDAY, isPresent: false },
        MEMBER,
      );

      expect(empty.reason).toBeNull();
      expect(missing.reason).toBeNull();
    });

    it('ghi lý do vào cả nhánh tạo mới lẫn nhánh cập nhật của upsert', async () => {
      await service.mark(
        GUILD,
        {
          characterId: CHARACTER_ID,
          sessionId: SATURDAY,
          isPresent: false,
          reason: 'Ốm',
        },
        MEMBER,
      );

      const [args] = prisma.attendanceRecord.upsert.mock.calls[0] as [
        {
          create: { reason: string | null };
          update: { reason: string | null };
        },
      ];
      expect(args.create.reason).toBe('Ốm');
      expect(args.update.reason).toBe('Ốm');
    });
  });

  describe('getCharacters', () => {
    it('trả cả bang, đã lược danh tính Discord', async () => {
      characters.listRowsInGuild.mockResolvedValue([
        { ...OWN_ROW, discordId: '123456789012345678', role: GuildRole.MEMBER },
        { id: OTHER_CHARACTER_ID, name: 'Mèo', guildClass: GuildClass.TO_VAN },
      ]);

      await expect(service.getCharacters(GUILD)).resolves.toEqual([
        OWN_ROW,
        { id: OTHER_CHARACTER_ID, name: 'Mèo', guildClass: GuildClass.TO_VAN },
      ]);
      expect(characters.listRowsInGuild).toHaveBeenCalledWith(GUILD);
    });
  });

  describe('điểm danh theo vai', () => {
    it('bang chúng điểm danh hộ người khác thì bị chặn', async () => {
      await expect(
        service.mark(
          GUILD,
          {
            characterId: OTHER_CHARACTER_ID,
            sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
            isPresent: true,
          },
          MEMBER,
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.attendanceRecord.upsert).not.toHaveBeenCalled();
    });

    it('quản trị viên điểm danh hộ được và ghi lại người bấm', async () => {
      characters.findByDiscordId.mockResolvedValue(null);

      await service.mark(
        GUILD,
        {
          characterId: OTHER_CHARACTER_ID,
          sessionId: SESSION_IDS['Thứ 7 · Bang Chiến'],
          isPresent: true,
        },
        ADMIN,
      );

      const [args] = prisma.attendanceRecord.upsert.mock.calls[0] as [
        {
          create: { markedByCharacterId: string | null };
          update: { markedByCharacterId: string | null };
        },
      ];
      expect(args.create.markedByCharacterId).toBeNull();
      expect(args.update.markedByCharacterId).toBeNull();
    });
  });

  describe('getSummary', () => {
    const answer = (
      sessionId: string,
      characterId: string,
      isPresent: boolean,
    ) => ({
      characterId,
      sessionId,
      isPresent,
      markedAt: vn('2026-07-22T09:00'),
      reason: null,
    });

    it('đếm Có/Không theo từng trận, không kèm danh tính', async () => {
      prisma.attendanceRecord.findMany.mockResolvedValue([
        answer('session-sat', 'a', true),
        answer('session-sat', 'b', true),
        answer('session-sat', 'c', true),
        answer('session-sat', 'd', false),
      ]);

      await expect(service.getSummary(GUILD)).resolves.toEqual([
        { sessionId: 'session-tue', coCount: 0, khongCount: 0 },
        { sessionId: 'session-sat', coCount: 3, khongCount: 1 },
      ]);
    });

    it('đếm lần nghỉ phủ trận vào khongCount', async () => {
      leaves.windowsForSessions.mockResolvedValue([WEEK_LEAVE]);

      await expect(service.getSummary(GUILD)).resolves.toEqual([
        { sessionId: 'session-tue', coCount: 0, khongCount: 1 },
        { sessionId: 'session-sat', coCount: 0, khongCount: 1 },
      ]);
    });

    it('đọc đúng tuần được truyền, không phải tuần đang mở', async () => {
      await service.getSummary(GUILD, '2026-08-31T00:00:00.000Z');

      expect(battleSessions.listByWeek).toHaveBeenCalledWith(
        GUILD,
        '2026-08-31T00:00:00.000Z',
      );
    });

    it('không truyền gì thì vẫn là tuần đang mở', async () => {
      await service.getSummary(GUILD);

      expect(battleSessions.listByWeek).toHaveBeenCalledWith(GUILD, undefined);
    });
  });

  describe('getRecords - nghỉ phép', () => {
    it('trả phần tử source "leave" cho ô chưa trả lời trong khoảng nghỉ', async () => {
      leaves.windowsForSessions.mockResolvedValue([WEEK_LEAVE]);

      const records = await service.getRecords(GUILD);

      expect(records).toHaveLength(2);
      expect(records).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            characterId: CHARACTER_ID,
            sessionId: 'session-sat',
            isPresent: false,
            reason: 'du lịch',
            source: 'leave',
          }),
        ]),
      );
    });

    it('record "Có" thắng lần nghỉ', async () => {
      leaves.windowsForSessions.mockResolvedValue([WEEK_LEAVE]);
      prisma.attendanceRecord.findMany.mockResolvedValue([
        {
          characterId: CHARACTER_ID,
          sessionId: 'session-sat',
          isPresent: true,
          markedAt: vn('2026-07-22T10:00'),
          reason: null,
        },
      ]);

      const records = await service.getRecords(GUILD);
      const sat = records.find((r) => r.sessionId === 'session-sat');

      expect(sat).toMatchObject({ isPresent: true, source: 'answer' });
    });

    it('sau khi hủy nghỉ, record "Có" vẫn còn', async () => {
      leaves.windowsForSessions.mockResolvedValue([
        { ...WEEK_LEAVE, cancelledAt: vn('2026-07-22T11:00') },
      ]);
      prisma.attendanceRecord.findMany.mockResolvedValue([
        {
          characterId: CHARACTER_ID,
          sessionId: 'session-sat',
          isPresent: true,
          markedAt: vn('2026-07-22T10:00'),
          reason: null,
        },
      ]);

      const records = await service.getRecords(GUILD);

      expect(records.find((r) => r.sessionId === 'session-sat')).toMatchObject({
        isPresent: true,
        source: 'answer',
      });
    });
  });

  describe('tự động điểm danh', () => {
    it('trả phần tử source "auto" là "Có" cho ô chưa trả lời', async () => {
      autoAttend.windowsForSessions.mockResolvedValue([WEEK_AUTO_ATTEND]);

      const records = await service.getRecords(GUILD);

      expect(records).toHaveLength(2);
      expect(records).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            characterId: CHARACTER_ID,
            sessionId: 'session-sat',
            isPresent: true,
            reason: null,
            source: 'auto',
          }),
        ]),
      );
    });

    it('record "Không" bấm tay thắng tự động điểm danh', async () => {
      autoAttend.windowsForSessions.mockResolvedValue([WEEK_AUTO_ATTEND]);
      prisma.attendanceRecord.findMany.mockResolvedValue([
        {
          characterId: CHARACTER_ID,
          sessionId: 'session-sat',
          isPresent: false,
          markedAt: vn('2026-07-22T10:00'),
          reason: 'bận',
        },
      ]);

      const records = await service.getRecords(GUILD);

      expect(records.find((r) => r.sessionId === 'session-sat')).toMatchObject({
        isPresent: false,
        source: 'answer',
      });
    });

    it('lần nghỉ thắng tự động điểm danh', async () => {
      leaves.windowsForSessions.mockResolvedValue([WEEK_LEAVE]);
      autoAttend.windowsForSessions.mockResolvedValue([WEEK_AUTO_ATTEND]);

      const records = await service.getRecords(GUILD);

      expect(records.map((r) => r.source)).toEqual(['leave', 'leave']);
    });

    it('đếm ô tự động vào coCount', async () => {
      autoAttend.windowsForSessions.mockResolvedValue([WEEK_AUTO_ATTEND]);

      await expect(service.getSummary(GUILD)).resolves.toEqual([
        { sessionId: 'session-tue', coCount: 1, khongCount: 0 },
        { sessionId: 'session-sat', coCount: 1, khongCount: 0 },
      ]);
    });
  });

  describe('getRecords', () => {
    it('chỉ đọc record của các trận trong tuần đang mở', async () => {
      prisma.attendanceRecord.findMany.mockResolvedValue([]);

      await service.getRecords(GUILD);

      expect(prisma.attendanceRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            sessionId: { in: ['session-tue', 'session-sat'] },
            session: { guildId: GUILD },
          },
        }),
      );
    });

    it('không lọc theo nhân vật — ai cũng đọc được lượt của cả bang', async () => {
      prisma.attendanceRecord.findMany.mockResolvedValue([]);

      await service.getRecords(GUILD);

      const [args] = prisma.attendanceRecord.findMany.mock.calls[0] as [
        { where: { characterId?: string } },
      ];
      expect(args.where.characterId).toBeUndefined();
    });

    it('đọc đúng tuần được truyền, không phải tuần đang mở', async () => {
      prisma.attendanceRecord.findMany.mockResolvedValue([]);

      await service.getRecords(GUILD, '2026-08-31T00:00:00.000Z');

      expect(battleSessions.listByWeek).toHaveBeenCalledWith(
        GUILD,
        '2026-08-31T00:00:00.000Z',
      );
    });

    it('không truyền gì thì vẫn là tuần đang mở', async () => {
      prisma.attendanceRecord.findMany.mockResolvedValue([]);

      await service.getRecords(GUILD);

      expect(battleSessions.listByWeek).toHaveBeenCalledWith(GUILD, undefined);
    });

    it('dựng record qua codec — markedAt ra ISO string', async () => {
      prisma.attendanceRecord.findMany.mockResolvedValue([
        {
          characterId: CHARACTER_ID,
          sessionId: 'session-sat',
          isPresent: true,
          markedAt: WEDNESDAY,
          reason: null,
        },
      ]);

      await expect(service.getRecords(GUILD)).resolves.toEqual([
        {
          characterId: CHARACTER_ID,
          sessionId: 'session-sat',
          isPresent: true,
          markedAt: WEDNESDAY.toISOString(),
          reason: null,
          source: 'answer',
        },
      ]);
    });
  });
});

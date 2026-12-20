import { BadRequestException, NotFoundException } from '@nestjs/common';
import { guildWarDeadline } from '@guild/shared/lib';

import { FixedClock } from '../../../common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { BattleSessionsService } from '../battle-sessions.service';
import {
  getEditableWeeks,
  guildWarMatchCount,
  weekStartOf,
} from '../session-schedule';
import { vn } from '../../../__tests__/vn-date';

/** The active Guild every call in this spec acts in. */
const GUILD = 'giang-ho';

// Wednesday 2026-07-22 → the open week starts Monday 2026-07-20, the next one 2026-07-27.
const WEDNESDAY = vn('2026-07-22T12:00');
const WEEK_START = weekStartOf(vn('2026-07-20T00:00'));
const NEXT_WEEK_START = weekStartOf(vn('2026-07-27T00:00'));
/** Battle time after WEDNESDAY, so a row using it is still to be played. */
const UPCOMING = vn('2026-07-23T20:30');
const LAST_WEEK_START = weekStartOf(vn('2026-07-13T00:00'));

/**
 * Read the first argument of call number `index` — jest.Mock loses the types, so unwrap once here
 * instead of scattering casts across the file.
 * @param mock - Mock to inspect
 * @param index - Which call (0-based)
 * @returns The first argument of that call
 */
function firstArg(mock: jest.Mock, index: number): unknown {
  return (mock.mock.calls[index] as unknown[])[0];
}

/**
 * Build a BattleSession row as Prisma returns it (with `_count`).
 * @param overrides - Fields to override
 * @returns The fake BattleSession row
 */
function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 'session-tue',
    dateTime: vn('2026-07-21T20:30'),
    deadline: vn('2026-07-21T10:00'),
    opponent: 'Hắc Long Đường',
    isGuildWar: false,
    matchCount: 2,
    weekStart: WEEK_START,
    attendanceClosedAt: null,
    _count: { attendanceRecords: 0, formationMatches: 0 },
    ...overrides,
  };
}

/**
 * The week's Guild War row exactly as the rules say it should be stored.
 * Built from the same functions the service uses, so "already correct" cannot drift into a
 * hand-copied constant that quietly stops matching.
 * @param overrides - Fields to break on purpose
 * @returns The Guild War row of WEEK_START
 */
function guildWarRow(overrides: Record<string, unknown> = {}) {
  return row({
    id: 'gw-giang-ho-2026-07-20',
    dateTime: vn('2026-07-23T20:30'),
    deadline: guildWarDeadline(WEEK_START),
    opponent: null,
    isGuildWar: true,
    matchCount: guildWarMatchCount(WEEK_START),
    ...overrides,
  });
}

describe('BattleSessionsService', () => {
  let service: BattleSessionsService;
  /** Build the service with a fixed clock — a few tests need a moment other than WEDNESDAY. */
  let makeService: (now: Date) => BattleSessionsService;
  let prisma: {
    battleSession: {
      upsert: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      delete: jest.Mock;
    };
    formationMatch: { deleteMany: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      battleSession: {
        upsert: jest.fn().mockResolvedValue(row()),
        findMany: jest.fn().mockResolvedValue([row()]),
        findUnique: jest.fn().mockResolvedValue(row()),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockImplementation(() => Promise.resolve(row())),
        update: jest.fn().mockImplementation(() => Promise.resolve(row())),
        delete: jest.fn().mockResolvedValue(row()),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      formationMatch: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      // The array form runs the given queries together; the callback form gets the client itself.
      $transaction: jest
        .fn()
        .mockImplementation((arg: unknown) =>
          Array.isArray(arg)
            ? Promise.all(arg)
            : (arg as (tx: unknown) => unknown)(prisma),
        ),
    };

    makeService = (now: Date) =>
      new BattleSessionsService(
        prisma as unknown as PrismaService,
        new FixedClock(now),
      );
    service = makeService(WEDNESDAY);
  });

  describe('ensureGuildWar qua listByWeek', () => {
    it('upsert theo id tất định nên gọi nhiều lần vẫn một trận', async () => {
      await service.listByWeek(GUILD);
      await service.listByWeek(GUILD);

      expect(prisma.battleSession.upsert).toHaveBeenCalledTimes(2);
      expect(firstArg(prisma.battleSession.upsert, 0)).toMatchObject({
        where: { id: 'gw-giang-ho-2026-07-20' },
        create: { id: 'gw-giang-ho-2026-07-20', guildId: GUILD },
      });
    });

    it('mỗi bang sinh Bang Chiến của riêng mình, cùng hạn chót và số trận', async () => {
      await service.listByWeek(GUILD);
      await service.listByWeek('lon-ton');

      const giangHo = firstArg(prisma.battleSession.upsert, 0) as {
        create: { deadline: Date; matchCount: number };
      };
      expect(firstArg(prisma.battleSession.upsert, 1)).toMatchObject({
        where: { id: 'gw-lon-ton-2026-07-20' },
        create: {
          id: 'gw-lon-ton-2026-07-20',
          guildId: 'lon-ton',
          deadline: giangHo.create.deadline,
          matchCount: giangHo.create.matchCount,
        },
      });
    });

    it('ghi đè hạn chót 11:00 Thứ 7 cả khi tạo lẫn khi hàng đã tồn tại', async () => {
      await service.listByWeek(GUILD);

      expect(firstArg(prisma.battleSession.upsert, 0)).toMatchObject({
        create: { deadline: vn('2026-07-25T11:00') },
        update: { deadline: vn('2026-07-25T11:00') },
      });
    });

    it('không tự sinh trận cho tuần đã qua', async () => {
      await service.listByWeek(GUILD, LAST_WEEK_START.toISOString());

      expect(prisma.battleSession.upsert).not.toHaveBeenCalled();
    });

    it('tuần chưa có Bang Chiến thì sinh ra, đúng một lượt ghi', async () => {
      prisma.battleSession.findMany.mockResolvedValue([row()]);

      await service.listByWeek(GUILD);

      expect(prisma.battleSession.upsert).toHaveBeenCalledTimes(1);
    });

    it('hạn chót sai luật thì trả về bản đã sửa, không phải bản đọc lần đầu', async () => {
      const stale = guildWarRow({ deadline: vn('2026-07-23T09:00') });
      prisma.battleSession.findMany
        .mockResolvedValueOnce([stale])
        .mockResolvedValueOnce([guildWarRow()]);

      const sessions = await service.listByWeek(GUILD);

      expect(prisma.battleSession.upsert).toHaveBeenCalledTimes(1);
      expect(sessions[0].deadline).toBe(
        guildWarDeadline(WEEK_START).toISOString(),
      );
    });

    it('số trận sai luật thì trả về bản đã sửa, không phải bản đọc lần đầu', async () => {
      const correct = guildWarMatchCount(WEEK_START);
      prisma.battleSession.findMany
        .mockResolvedValueOnce([guildWarRow({ matchCount: correct + 1 })])
        .mockResolvedValueOnce([guildWarRow()]);

      const sessions = await service.listByWeek(GUILD);

      expect(prisma.battleSession.upsert).toHaveBeenCalledTimes(1);
      expect(sessions[0].matchCount).toBe(correct);
    });

    it('mọi thứ đã đúng thì không ghi gì cả', async () => {
      // This is what the change promised: an ordinary schedule read issues no write at all.
      prisma.battleSession.findMany.mockResolvedValue([guildWarRow()]);

      await service.listByWeek(GUILD);

      expect(prisma.battleSession.upsert).not.toHaveBeenCalled();
      expect(prisma.battleSession.findMany).toHaveBeenCalledTimes(1);
    });

    it('tuần ngoài phạm vi xếp lịch chỉ đọc đúng một lần', async () => {
      await service.listByWeek(GUILD, LAST_WEEK_START.toISOString());

      expect(prisma.battleSession.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.battleSession.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('listByWeek nhận mốc tuần từ query', () => {
    // Returning 400 to the user is `weekStartQuerySchema`'s job at the HTTP boundary; the service
    // layer only has to throw immediately instead of letting `Invalid Date` reach Prisma.
    it('chuỗi hỏng thì ném ngay, không rơi xuống Prisma', async () => {
      await expect(service.listByWeek(GUILD, 'xyz')).rejects.toThrow(
        RangeError,
      );
      expect(prisma.battleSession.findMany).not.toHaveBeenCalled();
    });

    it('mốc giữa tuần quy về Thứ 2 trước khi truy vấn', async () => {
      await service.listByWeek(GUILD, vn('2026-07-22T12:00').toISOString());

      expect(firstArg(prisma.battleSession.findMany, 0)).toMatchObject({
        where: { guildId: GUILD, weekStart: WEEK_START },
      });
    });

    it('bỏ trống thì đọc tuần đang mở', async () => {
      await service.listByWeek(GUILD);

      expect(firstArg(prisma.battleSession.findMany, 0)).toMatchObject({
        where: { weekStart: WEEK_START },
      });
    });

    it('getActiveWeek trả mốc Thứ 2 của tuần đang mở', () => {
      expect(service.getActiveWeek().toISOString()).toBe(
        WEEK_START.toISOString(),
      );
    });

    it('getCurrentWeek trả tuần đang mở, không cần danh sách tuần sửa được', () => {
      expect(service.getCurrentWeek()).toEqual({
        weekStart: WEEK_START.toISOString(),
        weekEnd: getEditableWeeks(WEDNESDAY)[0].weekEnd.toISOString(),
        isActive: true,
      });
    });
  });

  describe('ensureWeekMaterialized', () => {
    it('gọi hai lần cho cùng tuần chỉ upsert theo một id, không sinh trận trùng', async () => {
      await service.ensureWeekMaterialized(GUILD, WEEK_START);
      await service.ensureWeekMaterialized(GUILD, WEEK_START);

      // The same id in both `where` and `create`, so the second call lands on the update branch of
      // the same row and cannot produce a second session.
      expect(firstArg(prisma.battleSession.upsert, 0)).toMatchObject({
        where: { id: 'gw-giang-ho-2026-07-20' },
        create: { id: 'gw-giang-ho-2026-07-20' },
      });
      expect(firstArg(prisma.battleSession.upsert, 1)).toEqual(
        firstArg(prisma.battleSession.upsert, 0),
      );
    });

    it('tuần đã qua là no-op', async () => {
      await service.ensureWeekMaterialized(GUILD, LAST_WEEK_START);

      expect(prisma.battleSession.upsert).not.toHaveBeenCalled();
    });

    it('hàng đã đúng luật thì không ghi lại', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(guildWarRow());

      await service.ensureWeekMaterialized(GUILD, WEEK_START);

      expect(prisma.battleSession.upsert).not.toHaveBeenCalled();
    });
  });

  describe('readWeekSessions', () => {
    it('trả về nhãn đã dựng và không tự sinh trận', async () => {
      const sessions = await service.readWeekSessions(GUILD, WEEK_START);

      expect(prisma.battleSession.upsert).not.toHaveBeenCalled();
      expect(sessions).toEqual([
        {
          id: 'session-tue',
          label: 'Thứ 3 · 20:30',
          dateTime: vn('2026-07-21T20:30'),
          isGuildWar: false,
          matchCount: 2,
          opponent: 'Hắc Long Đường',
        },
      ]);
    });
  });

  describe('readStartedSessions', () => {
    it('đọc các ngày đã tới giờ đánh, mới nhất trước, nhãn đã dựng', async () => {
      const sessions = await service.readStartedSessions(GUILD, null);

      expect(prisma.battleSession.findMany).toHaveBeenCalledWith({
        where: { guildId: GUILD, dateTime: { lte: WEDNESDAY } },
        orderBy: { dateTime: 'desc' },
        select: {
          id: true,
          dateTime: true,
          isGuildWar: true,
          matchCount: true,
          opponent: true,
        },
      });
      expect(sessions).toEqual([
        {
          id: 'session-tue',
          label: 'Thứ 3 · 20:30',
          dateTime: vn('2026-07-21T20:30'),
          isGuildWar: false,
          matchCount: 2,
          opponent: 'Hắc Long Đường',
        },
      ]);
    });

    it('chỉ đọc từ mốc cho trước khi có', async () => {
      const since = vn('2026-07-08T12:00');

      await service.readStartedSessions(GUILD, since);

      expect(prisma.battleSession.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { guildId: GUILD, dateTime: { gte: since, lte: WEDNESDAY } },
        }),
      );
    });
  });

  describe('readStartedPage', () => {
    const NO_FILTER = { opponent: null, isGuildWar: null, onlyIds: null };
    const SCHEDULED_FIELDS = {
      id: true,
      dateTime: true,
      isGuildWar: true,
      matchCount: true,
      opponent: true,
    };

    beforeEach(() => {
      prisma.battleSession.count.mockResolvedValue(7);
    });

    it('đọc một trang ngày đã bắt đầu, mới nhất trước, cùng giờ thì id lớn hơn trước, kèm tổng', async () => {
      const page = await service.readStartedPage(GUILD, {
        skip: 20,
        take: 10,
        ...NO_FILTER,
      });

      expect(prisma.battleSession.findMany).toHaveBeenCalledWith({
        where: { guildId: GUILD, dateTime: { lte: WEDNESDAY } },
        orderBy: [{ dateTime: 'desc' }, { id: 'desc' }],
        skip: 20,
        take: 10,
        select: SCHEDULED_FIELDS,
      });
      expect(prisma.battleSession.count).toHaveBeenCalledWith({
        where: { guildId: GUILD, dateTime: { lte: WEDNESDAY } },
      });
      expect(page).toEqual({
        items: [
          {
            id: 'session-tue',
            label: 'Thứ 3 · 20:30',
            dateTime: vn('2026-07-21T20:30'),
            isGuildWar: false,
            matchCount: 2,
            opponent: 'Hắc Long Đường',
          },
        ],
        total: 7,
      });
    });

    it('đọc trang và tổng trong cùng một transaction', async () => {
      await service.readStartedPage(GUILD, { skip: 0, take: 10, ...NO_FILTER });

      expect(prisma.$transaction).toHaveBeenCalledWith([
        expect.anything(),
        expect.anything(),
      ]);
    });

    it('lọc theo đối thủ không phân biệt hoa thường, loại buổi và danh sách id', async () => {
      await service.readStartedPage(GUILD, {
        skip: 0,
        take: 10,
        opponent: 'thiên hạ',
        isGuildWar: false,
        onlyIds: ['a', 'b'],
      });

      const where = {
        guildId: GUILD,
        dateTime: { lte: WEDNESDAY },
        opponent: { contains: 'thiên hạ', mode: 'insensitive' },
        isGuildWar: false,
        id: { in: ['a', 'b'] },
      };
      expect(prisma.battleSession.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where }),
      );
      expect(prisma.battleSession.count).toHaveBeenCalledWith({ where });
    });

    it('danh sách id rỗng ra trang rỗng mà không hỏi DB', async () => {
      await expect(
        service.readStartedPage(GUILD, {
          skip: 0,
          take: 10,
          ...NO_FILTER,
          onlyIds: [],
        }),
      ).resolves.toEqual({ items: [], total: 0 });
      expect(prisma.battleSession.findMany).not.toHaveBeenCalled();
    });
  });

  describe('listWeekAnchors', () => {
    it('trả về mốc tuần có kiểu, mới nhất trước', async () => {
      prisma.battleSession.findMany.mockResolvedValue([
        { weekStart: NEXT_WEEK_START },
        { weekStart: WEEK_START },
      ]);

      const anchors = await service.listWeekAnchors(GUILD);

      expect(anchors).toEqual([NEXT_WEEK_START, WEEK_START]);
    });
  });

  describe('create', () => {
    it('tạo được trận cho tuần đang mở và tuần kế tiếp', async () => {
      await service.create(GUILD, {
        dateTime: vn('2026-07-23T20:30').toISOString(),
        deadline: vn('2026-07-23T10:00').toISOString(),
        matchCount: 2,
        opponent: 'Hắc Long Đường',
      });

      expect(firstArg(prisma.battleSession.create, 0)).toMatchObject({
        data: { weekStart: WEEK_START, opponent: 'Hắc Long Đường' },
      });

      await service.create(GUILD, {
        dateTime: vn('2026-07-28T20:30').toISOString(),
        deadline: vn('2026-07-28T10:00').toISOString(),
        matchCount: 2,
      });

      expect(firstArg(prisma.battleSession.create, 1)).toMatchObject({
        data: { weekStart: NEXT_WEEK_START },
      });
    });

    it('từ chối tạo trận ở giờ đã qua trong tuần đang mở', async () => {
      await expect(
        service.create(GUILD, {
          dateTime: vn('2026-07-21T20:30').toISOString(),
          deadline: vn('2026-07-21T10:00').toISOString(),
          matchCount: 2,
        }),
      ).rejects.toThrow('Giờ đánh đã qua.');
      expect(prisma.battleSession.create).not.toHaveBeenCalled();
    });

    it('từ chối trận thuộc tuần đã qua', async () => {
      await expect(
        service.create(GUILD, {
          dateTime: vn('2026-07-14T20:30').toISOString(),
          deadline: vn('2026-07-14T10:00').toISOString(),
          matchCount: 2,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('từ chối hạn chót muộn hơn 10:00 sáng ngày đánh', async () => {
      await expect(
        service.create(GUILD, {
          dateTime: vn('2026-07-23T20:30').toISOString(),
          deadline: vn('2026-07-23T17:00').toISOString(),
          matchCount: 2,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('chấp nhận hạn chót đúng bằng trần', async () => {
      await service.create(GUILD, {
        dateTime: vn('2026-07-23T20:30').toISOString(),
        deadline: vn('2026-07-23T10:00').toISOString(),
        matchCount: 2,
      });

      expect(prisma.battleSession.create).toHaveBeenCalled();
    });

    it('trận trước 10:00 lấy giờ đánh làm trần', async () => {
      await expect(
        service.create(GUILD, {
          dateTime: vn('2026-07-23T08:00').toISOString(),
          deadline: vn('2026-07-23T09:00').toISOString(),
          matchCount: 2,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('quy tên bang rỗng về null', async () => {
      await service.create(GUILD, {
        dateTime: vn('2026-07-23T20:30').toISOString(),
        deadline: vn('2026-07-23T10:00').toISOString(),
        matchCount: 2,
        opponent: '',
      });

      expect(firstArg(prisma.battleSession.create, 0)).toMatchObject({
        data: { opponent: null },
      });
    });
  });

  describe('update', () => {
    it('báo 404 khi trận không còn tồn tại', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(null);

      await expect(
        service.update(GUILD, 'mat-roi', { opponent: 'Ai đó' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('từ chối đặt đối thủ cho Guild War', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({ id: 'gw-giang-ho-2026-07-20', isGuildWar: true, opponent: null }),
      );

      await expect(
        service.update(GUILD, 'gw-giang-ho-2026-07-20', { opponent: 'Ai đó' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('từ chối sửa hạn chót của Guild War', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({ id: 'gw-giang-ho-2026-07-20', isGuildWar: true, opponent: null }),
      );

      await expect(
        service.update(GUILD, 'gw-giang-ho-2026-07-20', {
          deadline: vn('2026-07-23T10:00').toISOString(),
          matchCount: 2,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('lỗi sửa hạn chót Guild War nêu đúng giờ hạn cố định', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({
          id: 'gw-giang-ho-2026-07-20',
          isGuildWar: true,
          opponent: null,
          dateTime: UPCOMING,
        }),
      );

      await expect(
        service.update(GUILD, 'gw-giang-ho-2026-07-20', {
          deadline: vn('2026-07-23T10:00').toISOString(),
        }),
      ).rejects.toThrow(
        'Hạn chót của trận Bang Chiến cố định 11:00 Thứ 7, không sửa được.',
      );
    });

    it('dời Guild War sang tuần khác thì hạn chót tính lại theo tuần mới', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({
          id: 'gw-giang-ho-2026-07-20',
          isGuildWar: true,
          opponent: null,
          dateTime: vn('2026-07-25T20:00'),
          deadline: vn('2026-07-25T11:00'),
        }),
      );

      await service.update(GUILD, 'gw-giang-ho-2026-07-20', {
        dateTime: vn('2026-08-01T20:00').toISOString(),
      });

      expect(firstArg(prisma.battleSession.update, 0)).toMatchObject({
        data: {
          weekStart: NEXT_WEEK_START,
          deadline: vn('2026-08-01T11:00'),
        },
      });
    });

    it('từ chối khi dời giờ đánh khiến hạn chót cũ vượt trần', async () => {
      // A legacy row under the previous rule: a Thursday session with a 17:00 Thursday deadline.
      prisma.battleSession.findUnique.mockResolvedValue(
        row({
          dateTime: vn('2026-07-23T20:30'),
          deadline: vn('2026-07-23T17:00'),
        }),
      );

      await expect(
        service.update(GUILD, 'session-tue', {
          dateTime: vn('2026-07-21T20:30').toISOString(),
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('dời trận sang tuần khác thì cập nhật weekStart', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({ dateTime: UPCOMING }),
      );

      await service.update(GUILD, 'session-tue', {
        dateTime: vn('2026-07-28T20:30').toISOString(),
      });

      expect(firstArg(prisma.battleSession.update, 0)).toMatchObject({
        where: { id: 'session-tue' },
        data: { weekStart: NEXT_WEEK_START },
      });
    });

    it('formationMatchCount đếm số đội hình đã xếp cho ngày đánh', async () => {
      prisma.battleSession.findMany.mockResolvedValue([
        row({ _count: { attendanceRecords: 3, formationMatches: 2 } }),
      ]);

      const [session] = await service.listByWeek(
        GUILD,
        WEEK_START.toISOString(),
      );

      expect(session.formationMatchCount).toBe(2);
    });

    it('ngày đã gửi đội hình thì khoá dù hạn còn xa', async () => {
      prisma.battleSession.findMany.mockResolvedValue([
        row({ attendanceClosedAt: vn('2026-07-21T08:00') }),
      ]);

      const [session] = await makeService(vn('2026-07-21T09:00')).listByWeek(
        GUILD,
        WEEK_START.toISOString(),
      );

      expect(session.isAttendanceClosed).toBe(true);
    });

    it('canReopenAttendance chỉ bật khi đã gửi đội hình và hạn còn', async () => {
      prisma.battleSession.findMany.mockResolvedValue([
        row({ attendanceClosedAt: vn('2026-07-21T08:00') }),
      ]);

      const [stillOpen] = await makeService(vn('2026-07-21T09:00')).listByWeek(
        GUILD,
        WEEK_START.toISOString(),
      );
      const [pastDeadline] = await makeService(
        vn('2026-07-21T11:00'),
      ).listByWeek(GUILD, WEEK_START.toISOString());

      expect(stillOpen.canReopenAttendance).toBe(true);
      expect(pastDeadline.canReopenAttendance).toBe(false);
    });

    it('ngày chưa gửi đội hình thì không có gì để mở lại', async () => {
      const [session] = await makeService(vn('2026-07-21T09:00')).listByWeek(
        GUILD,
        WEEK_START.toISOString(),
      );

      expect(session.canReopenAttendance).toBe(false);
    });

    it('isAttendanceClosed theo thời điểm dựng response', async () => {
      prisma.battleSession.findMany.mockResolvedValue([
        row({ deadline: vn('2026-07-21T10:00') }),
      ]);

      const [before] = await makeService(vn('2026-07-21T09:00')).listByWeek(
        GUILD,
        WEEK_START.toISOString(),
      );
      const [after] = await makeService(vn('2026-07-21T11:00')).listByWeek(
        GUILD,
        WEEK_START.toISOString(),
      );

      expect(before.isAttendanceClosed).toBe(false);
      expect(after.isAttendanceClosed).toBe(true);
    });

    it('từ chối sửa trận thuộc tuần đã qua', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({ weekStart: LAST_WEEK_START, dateTime: vn('2026-07-14T20:30') }),
      );

      await expect(
        service.update(GUILD, 'session-tue', { opponent: 'Ai đó' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('trận đã đánh', () => {
    it('không cho dời trận chưa đánh về giờ đã qua', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({ dateTime: UPCOMING }),
      );

      await expect(
        service.update(GUILD, 'session-tue', {
          dateTime: vn('2026-07-22T08:00').toISOString(),
        }),
      ).rejects.toThrow('Giờ đánh đã qua.');
      expect(prisma.battleSession.update).not.toHaveBeenCalled();
    });

    it('không cho sửa scrim đã qua giờ đánh, kể cả chỉ đổi tên đối thủ', async () => {
      await expect(
        service.update(GUILD, 'session-tue', { opponent: 'Tên mới' }),
      ).rejects.toThrow('Trận này đã đánh xong nên không sửa hay xoá được.');
      expect(prisma.battleSession.update).not.toHaveBeenCalled();
    });

    it('không cho xoá scrim đã qua giờ đánh', async () => {
      await expect(service.remove(GUILD, 'session-tue')).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.battleSession.delete).not.toHaveBeenCalled();
    });

    it('trận đúng giờ đánh đã tính là đã đánh', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({ dateTime: WEDNESDAY }),
      );

      await expect(service.remove(GUILD, 'session-tue')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('closeAttendance', () => {
    it('ghi mốc khoá bằng giờ hiện tại', async () => {
      await makeService(vn('2026-07-21T09:00')).closeAttendance(
        GUILD,
        'session-tue',
      );

      expect(firstArg(prisma.battleSession.updateMany, 0)).toMatchObject({
        where: { id: 'session-tue' },
        data: { attendanceClosedAt: vn('2026-07-21T09:00') },
      });
    });

    it('chỉ ghi khi ngày còn mở, nên gửi lại giữ nguyên mốc đầu tiên', async () => {
      await service.closeAttendance(GUILD, 'session-tue');

      expect(firstArg(prisma.battleSession.updateMany, 0)).toMatchObject({
        where: { attendanceClosedAt: null },
      });
    });
  });

  describe('reopenAttendance', () => {
    it('xoá mốc khoá để thành viên điểm danh lại được', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({ attendanceClosedAt: vn('2026-07-21T08:00') }),
      );

      await makeService(vn('2026-07-21T09:00')).reopenAttendance(
        GUILD,
        'session-tue',
      );

      expect(firstArg(prisma.battleSession.update, 0)).toMatchObject({
        where: { id: 'session-tue' },
        data: { attendanceClosedAt: null },
      });
    });

    it('ngày chưa khoá thì trả về nguyên trạng, không ghi gì', async () => {
      const session = await makeService(
        vn('2026-07-21T09:00'),
      ).reopenAttendance(GUILD, 'session-tue');

      expect(session.isAttendanceClosed).toBe(false);
      expect(prisma.battleSession.update).not.toHaveBeenCalled();
    });

    it('hạn đã qua thì từ chối, vì mở lại cũng vẫn khoá', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({ attendanceClosedAt: vn('2026-07-21T08:00') }),
      );

      await expect(
        makeService(vn('2026-07-21T11:00')).reopenAttendance(
          GUILD,
          'session-tue',
        ),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.battleSession.update).not.toHaveBeenCalled();
    });

    it('không tìm thấy ngày đánh thì 404', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(null);

      await expect(service.reopenAttendance(GUILD, 'không-có')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('remove', () => {
    it('xoá được scrim của tuần đang mở', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({ dateTime: UPCOMING }),
      );

      await service.remove(GUILD, 'session-tue');

      expect(prisma.battleSession.delete).toHaveBeenCalledWith({
        where: { id: 'session-tue' },
      });
    });

    it('không cho xoá Guild War', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({ id: 'gw-giang-ho-2026-07-20', isGuildWar: true }),
      );

      await expect(
        service.remove(GUILD, 'gw-giang-ho-2026-07-20'),
      ).rejects.toThrow(BadRequestException);
    });

    it('không cho xoá trận thuộc tuần đã qua', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({ weekStart: LAST_WEEK_START }),
      );

      await expect(service.remove(GUILD, 'session-tue')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('số trận', () => {
    it('lưu số trận admin chọn khi tạo scrim', async () => {
      await service.create(GUILD, {
        dateTime: vn('2026-07-23T20:30').toISOString(),
        deadline: vn('2026-07-23T10:00').toISOString(),
        matchCount: 1,
      });

      expect(firstArg(prisma.battleSession.create, 0)).toMatchObject({
        data: { matchCount: 1 },
      });
    });

    it('ghi đè số trận của Bang Chiến theo luật xen kẽ, cả khi tạo lẫn khi đã tồn tại', async () => {
      // The week of 2026-08-31 is the anchor -> 2 matches; the week of 2026-09-07 -> 1 match.
      await makeService(vn('2026-09-02T12:00')).listByWeek(GUILD);

      expect(firstArg(prisma.battleSession.upsert, 0)).toMatchObject({
        create: { matchCount: 2 },
        update: { matchCount: 2 },
      });

      await makeService(vn('2026-09-09T12:00')).listByWeek(GUILD);

      expect(firstArg(prisma.battleSession.upsert, 1)).toMatchObject({
        create: { matchCount: 1 },
        update: { matchCount: 1 },
      });
    });

    it('từ chối sửa số trận của Bang Chiến', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({ id: 'gw-giang-ho-2026-07-20', isGuildWar: true, opponent: null }),
      );

      await expect(
        service.update(GUILD, 'gw-giang-ho-2026-07-20', { matchCount: 1 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('hạ số trận thì xoá đội hình vượt trần, trong cùng transaction với lệnh update', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({ dateTime: UPCOMING }),
      );

      await service.update(GUILD, 'session-tue', { matchCount: 1 });

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(firstArg(prisma.formationMatch.deleteMany, 0)).toMatchObject({
        where: { sessionId: 'session-tue', matchIndex: { gt: 1 } },
      });
      expect(firstArg(prisma.battleSession.update, 0)).toMatchObject({
        data: { matchCount: 1 },
      });
    });

    it('không đụng vào đội hình khi số trận giữ nguyên hoặc tăng', async () => {
      prisma.battleSession.findUnique.mockResolvedValue(
        row({ dateTime: UPCOMING }),
      );

      await service.update(GUILD, 'session-tue', { matchCount: 2 });

      expect(prisma.formationMatch.deleteMany).not.toHaveBeenCalled();
    });
  });
  describe('đọc mốc khoá cho luật nghỉ phép', () => {
    it('readCoverageInRange hỏi nửa mở [00:00 ngày đầu, 00:00 ngày sau ngày cuối) giờ VN', async () => {
      await service.readCoverageInRange(GUILD, '2026-10-05', '2026-10-12');

      expect(firstArg(prisma.battleSession.findMany, 0)).toMatchObject({
        where: {
          dateTime: { gte: vn('2026-10-05T00:00'), lt: vn('2026-10-13T00:00') },
        },
      });
    });

    it('readCoverageInRange xử lý được ngày cuối tháng', async () => {
      await service.readCoverageInRange(GUILD, '2026-10-30', '2026-10-31');

      expect(firstArg(prisma.battleSession.findMany, 0)).toMatchObject({
        where: { dateTime: { lt: vn('2026-11-01T00:00') } },
      });
    });

    it('readCoverageByIds trả về mốc khoá của các trận', async () => {
      prisma.battleSession.findMany.mockResolvedValue([
        row({ attendanceClosedAt: vn('2026-07-21T08:00') }),
      ]);

      // The mock ignores `select`, so assert the query asks for the closing moments.
      const [result] = await service.readCoverageByIds(GUILD, ['session-tue']);

      expect(result.attendanceClosedAt).toEqual(vn('2026-07-21T08:00'));
      expect(firstArg(prisma.battleSession.findMany, 0)).toMatchObject({
        select: { deadline: true, attendanceClosedAt: true },
      });
      expect(firstArg(prisma.battleSession.findMany, 0)).toMatchObject({
        where: { guildId: GUILD, id: { in: ['session-tue'] } },
      });
    });

    it('readCoverageInRange chỉ đọc ngày của bang được hỏi', async () => {
      await service.readCoverageInRange(GUILD, '2026-07-21', '2026-07-21');

      expect(firstArg(prisma.battleSession.findMany, 0)).toMatchObject({
        where: { guildId: GUILD },
      });
    });
  });

  describe('ngày đánh của bang khác', () => {
    beforeEach(() => {
      // The real query matches on id and Guild together: a day of another Guild is not found.
      prisma.battleSession.findUnique.mockImplementation(
        ({ where }: { where: { guildId?: string } }) =>
          Promise.resolve(where.guildId === GUILD ? row() : null),
      );
    });

    it.each([
      [
        'sửa',
        () => service.update('lon-ton', 'session-tue', { opponent: 'X' }),
      ],
      ['xoá', () => service.remove('lon-ton', 'session-tue')],
      [
        'mở lại điểm danh',
        () => service.reopenAttendance('lon-ton', 'session-tue'),
      ],
    ])('%s trả 404 và không ghi gì', async (_label, act) => {
      await expect(act()).rejects.toThrow(NotFoundException);
      expect(prisma.battleSession.update).not.toHaveBeenCalled();
      expect(prisma.battleSession.delete).not.toHaveBeenCalled();
    });

    it('đọc theo id trả null', async () => {
      await expect(
        service.findById('lon-ton', 'session-tue'),
      ).resolves.toBeNull();
    });

    it('đóng điểm danh chỉ chạm ngày của bang được hỏi', async () => {
      await service.closeAttendance(GUILD, 'session-tue');

      expect(firstArg(prisma.battleSession.updateMany, 0)).toMatchObject({
        where: { id: 'session-tue', guildId: GUILD },
      });
    });
  });
});

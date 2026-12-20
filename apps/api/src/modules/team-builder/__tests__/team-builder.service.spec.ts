import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  PreconditionFailedException,
} from '@nestjs/common';
import type { BattleSession } from '@guild/shared/schemas';

import { FixedClock } from '../../../common';
import { BattleSessionsService } from '../../battle-sessions/battle-sessions.public';
import { CharactersService } from '../../characters/characters.public';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import type { GuestsService } from '../guests.service';
import { TeamBuilderService } from '../team-builder.service';
import { guestsStub } from './guests-stub';
import { vn } from '../../../__tests__/vn-date';

/** The active Guild every call in this spec acts in. */
const GUILD = 'giang-ho';

// Wednesday — the Tuesday session is over, Thursday and Saturday are still ahead.
const WEDNESDAY = vn('2026-07-22T12:00');
const WEEK_START = vn('2026-07-20T00:00');

// The week's schedule as battle-sessions returns it: labels built, no extra counts.
const SCHEDULED_SESSIONS = [
  {
    id: 'session-tue',
    label: 'Thứ 3 · 20:30',
    dateTime: vn('2026-07-21T20:30'),
    opponent: 'Hắc Long Đường',
    isGuildWar: false,
    matchCount: 2,
  },
  {
    id: 'session-thu',
    label: 'Thứ 5 · 20:30',
    dateTime: vn('2026-07-23T20:30'),
    opponent: 'Thiên Nhẫn Giáo',
    isGuildWar: false,
    matchCount: 2,
  },
  {
    id: 'session-sat',
    label: 'Thứ 7 · Bang Chiến',
    dateTime: vn('2026-07-25T20:00'),
    opponent: null,
    isGuildWar: true,
    matchCount: 2,
  },
];

const FORMATION_MATCH_ROWS = [
  {
    sessionId: 'session-sat',
    matchIndex: 1,
    slots: [
      {
        slotId: 'team-1-pos-1',
        characterId: 'char-1',
        guestId: null,
        note: 'giữ buồng',
      },
      {
        slotId: 'team-1-pos-4',
        characterId: null,
        guestId: null,
        note: 'chừa cho X',
      },
    ],
  },
  {
    sessionId: 'session-sat',
    matchIndex: 2,
    slots: [
      {
        slotId: 'team-1-pos-1',
        characterId: 'char-2',
        guestId: null,
        note: null,
      },
    ],
  },
];

describe('TeamBuilderService.getFormations', () => {
  let service: TeamBuilderService;
  let prisma: {
    formationMatch: { findMany: jest.Mock };
    battleSession: { findMany: jest.Mock };
  };
  let battleSessions: {
    getActiveWeek: jest.Mock;
    ensureWeekMaterialized: jest.Mock;
    readWeekSessions: jest.Mock;
  };
  let characters: { listIds: jest.Mock };

  beforeEach(() => {
    prisma = {
      formationMatch: {
        findMany: jest.fn().mockResolvedValue(FORMATION_MATCH_ROWS),
      },
      battleSession: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'session-tue', formationVersion: 0 },
          { id: 'session-thu', formationVersion: 0 },
          { id: 'session-sat', formationVersion: 7 },
        ]),
      },
    };

    battleSessions = {
      getActiveWeek: jest.fn().mockReturnValue(WEEK_START),
      ensureWeekMaterialized: jest.fn().mockResolvedValue(undefined),
      readWeekSessions: jest.fn().mockResolvedValue(SCHEDULED_SESSIONS),
    };

    characters = { listIds: jest.fn().mockResolvedValue(new Set<string>()) };

    service = new TeamBuilderService(
      prisma as unknown as PrismaService,
      battleSessions as unknown as BattleSessionsService,
      characters as unknown as CharactersService,
      guestsStub(),
      new FixedClock(WEDNESDAY),
    );
  });

  it('trả về đủ 3 trận của tuần, sắp theo thời gian đánh', async () => {
    const result = await service.getFormations(GUILD);

    expect(result.map((item) => item.sessionId)).toEqual([
      'session-tue',
      'session-thu',
      'session-sat',
    ]);
  });

  it('trả version của từng ngày', async () => {
    const result = await service.getFormations(GUILD);

    expect(result.map((item) => item.version)).toEqual([0, 0, 7]);
  });

  it('đọc version TRƯỚC dữ liệu, tuần tự - lệch snapshot chỉ ra 412, không ra ghi đè câm', async () => {
    await service.getFormations(GUILD);

    expect(
      prisma.battleSession.findMany.mock.invocationCallOrder[0],
    ).toBeLessThan(prisma.formationMatch.findMany.mock.invocationCallOrder[0]);
  });

  it('thiếu version của một ngày (bị xoá giữa hai truy vấn) thì ném, không đoán 0', async () => {
    prisma.battleSession.findMany.mockResolvedValue([
      { id: 'session-tue', formationVersion: 0 },
    ]);

    await expect(service.getFormations(GUILD)).rejects.toThrow('session-thu');
  });

  it('ngày chưa xếp thì matches rỗng', async () => {
    const result = await service.getFormations(GUILD);
    const tuesday = result.find((item) => item.sessionId === 'session-tue');

    expect(tuesday?.matches).toEqual([]);
  });

  it('khoá trận đã qua giờ đánh, mở trận còn ở tương lai', async () => {
    const result = await service.getFormations(GUILD);

    expect(result.find((i) => i.sessionId === 'session-tue')?.locked).toBe(
      true,
    );
    expect(result.find((i) => i.sessionId === 'session-thu')?.locked).toBe(
      false,
    );
  });

  it('trả về hai trận của ngày, đúng thứ tự matchIndex', async () => {
    const result = await service.getFormations(GUILD);
    const saturday = result.find((item) => item.sessionId === 'session-sat');

    expect(saturday?.matches).toEqual([
      {
        slots: { 'team-1-pos-1': 'char-1' },
        notes: { 'team-1-pos-1': 'giữ buồng', 'team-1-pos-4': 'chừa cho X' },
      },
      { slots: { 'team-1-pos-1': 'char-2' }, notes: {} },
    ]);
  });

  it('hàng chỉ có ghi chú không lọt vào slots', async () => {
    const result = await service.getFormations(GUILD);
    const saturday = result.find((item) => item.sessionId === 'session-sat');

    expect(saturday?.matches[0].slots).not.toHaveProperty('team-1-pos-4');
    expect(saturday?.matches[0].notes['team-1-pos-4']).toBe('chừa cho X');
  });

  it('trận đã lưu nhưng không còn ô nào vẫn là một phần tử trong matches', async () => {
    // "No match 2" and "match 2 is empty" are distinguished at this layer, not in the codec: the
    // codec only sees an empty row array, the service knows whether a FormationMatch row exists.
    prisma.formationMatch.findMany.mockResolvedValue([
      { sessionId: 'session-sat', matchIndex: 1, slots: [] },
    ]);

    const result = await service.getFormations(GUILD);
    const saturday = result.find((item) => item.sessionId === 'session-sat');
    const thursday = result.find((item) => item.sessionId === 'session-thu');

    expect(saturday?.matches).toEqual([{ slots: {}, notes: {} }]);
    expect(thursday?.matches).toEqual([]);
  });

  it('đảm bảo trận của tuần đang mở tồn tại trước khi đọc', async () => {
    await service.getFormations(GUILD);

    expect(battleSessions.ensureWeekMaterialized).toHaveBeenCalledTimes(1);
    expect(battleSessions.ensureWeekMaterialized).toHaveBeenCalledWith(
      GUILD,
      WEEK_START,
    );
  });

  it('tuần cũ cũng gọi ensureWeekMaterialized — module lịch tự no-op', async () => {
    const lastWeek = vn('2026-07-13T00:00');

    await service.getFormations(GUILD, lastWeek.toISOString());

    expect(battleSessions.ensureWeekMaterialized).toHaveBeenCalledWith(
      GUILD,
      lastWeek,
    );
    expect(battleSessions.readWeekSessions).toHaveBeenCalledWith(
      GUILD,
      lastWeek,
    );
  });

  it('mốc giữa tuần đọc đúng tuần chứa ngày đó, không trả rỗng', async () => {
    // Deliberate behaviour change: this string previously matched no row and returned [].
    const result = await service.getFormations(
      GUILD,
      vn('2026-07-22T12:00').toISOString(),
    );

    expect(battleSessions.readWeekSessions).toHaveBeenCalledWith(
      GUILD,
      WEEK_START,
    );
    expect(result.map((item) => item.sessionId)).toEqual([
      'session-tue',
      'session-thu',
      'session-sat',
    ]);
  });

  // Returning 400 to the user is `weekStartQuerySchema`'s job at the HTTP boundary; here it is
  // enough that a malformed string stops before reaching the schedule module.
  it('mốc tuần hỏng thì ném ngay, không gọi xuống module lịch', async () => {
    await expect(service.getFormations(GUILD, 'xyz')).rejects.toThrow(
      RangeError,
    );
    expect(battleSessions.readWeekSessions).not.toHaveBeenCalled();
  });

  it('nhãn trận lấy từ lịch đánh, không tự dựng lại', async () => {
    const result = await service.getFormations(GUILD);

    expect(result.map((item) => item.label)).toEqual([
      'Thứ 3 · 20:30',
      'Thứ 5 · 20:30',
      'Thứ 7 · Bang Chiến',
    ]);
  });
});

describe('TeamBuilderService.getWeeks', () => {
  let service: TeamBuilderService;
  // No Prisma mocks: getWeeks only reads through the schedule module and no longer purges data.
  let prisma: Record<string, never>;
  let battleSessions: {
    getActiveWeek: jest.Mock;
    ensureWeekMaterialized: jest.Mock;
    listWeekAnchors: jest.Mock;
  };
  let characters: { listIds: jest.Mock };

  beforeEach(() => {
    prisma = {};
    battleSessions = {
      getActiveWeek: jest.fn().mockReturnValue(WEEK_START),
      ensureWeekMaterialized: jest.fn().mockResolvedValue(undefined),
      listWeekAnchors: jest
        .fn()
        .mockResolvedValue([WEEK_START, vn('2026-07-13T00:00')]),
    };

    characters = { listIds: jest.fn().mockResolvedValue(new Set<string>()) };

    service = new TeamBuilderService(
      prisma as unknown as PrismaService,
      battleSessions as unknown as BattleSessionsService,
      characters as unknown as CharactersService,
      guestsStub(),
      new FixedClock(WEDNESDAY),
    );
  });

  it('trả về các tuần có dữ liệu, mới nhất trước', async () => {
    const weeks = await service.getWeeks(GUILD);

    expect(weeks).toEqual([
      {
        weekStart: WEEK_START.toISOString(),
        weekEnd: vn('2026-07-25T23:59').toISOString(),
        isActive: true,
      },
      {
        weekStart: vn('2026-07-13T00:00').toISOString(),
        weekEnd: vn('2026-07-18T23:59').toISOString(),
        isActive: false,
      },
    ]);
  });

  it('chốt tuần ở Thứ 7 23:59 giờ VN, không phải Chủ nhật', async () => {
    const [week] = await service.getWeeks(GUILD);

    expect(week.weekEnd).toBe(vn('2026-07-25T23:59').toISOString());
  });

  it('đánh dấu đúng tuần đang mở khi tuần kế đã có trận', async () => {
    const nextWeek = vn('2026-07-27T00:00');
    battleSessions.listWeekAnchors.mockResolvedValue([nextWeek, WEEK_START]);

    const weeks = await service.getWeeks(GUILD);

    expect(weeks).toEqual([
      {
        weekStart: nextWeek.toISOString(),
        weekEnd: vn('2026-08-01T23:59').toISOString(),
        isActive: false,
      },
      {
        weekStart: WEEK_START.toISOString(),
        weekEnd: vn('2026-07-25T23:59').toISOString(),
        isActive: true,
      },
    ]);
  });

  it('nhận ra tuần đang mở kể cả khi mốc đến từ một Date khác instance', async () => {
    // The old string comparison happened to be right because both sides went through toISOString();
    // comparing instants does not depend on how the string is written.
    battleSessions.listWeekAnchors.mockResolvedValue([
      new Date(WEEK_START.getTime()),
    ]);

    const [week] = await service.getWeeks(GUILD);

    expect(week.isActive).toBe(true);
    expect(week.weekStart).toBe(WEEK_START.toISOString());
  });
});

describe('TeamBuilderService.purgeExpiredFormations', () => {
  let service: TeamBuilderService;
  let prisma: { formationMatch: { deleteMany: jest.Mock } };

  beforeEach(() => {
    prisma = {
      formationMatch: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) },
    };

    service = new TeamBuilderService(
      prisma as unknown as PrismaService,
      {} as unknown as BattleSessionsService,
      {} as unknown as CharactersService,
      guestsStub(),
      new FixedClock(WEDNESDAY),
    );
  });

  it('xoá đội hình của tuần bắt đầu sớm hơn 56 ngày trước', async () => {
    await service.purgeExpiredFormations(WEDNESDAY);

    expect(prisma.formationMatch.deleteMany).toHaveBeenCalledWith({
      where: { session: { weekStart: { lt: vn('2026-05-27T12:00') } } },
    });
  });

  it('chạy được độc lập, không cần dựng cả một tuần lịch', async () => {
    await expect(service.purgeExpiredFormations(WEDNESDAY)).resolves.toBe(2);
  });

  it('mốc cắt đi theo tham số now, không theo đồng hồ của service', async () => {
    await service.purgeExpiredFormations(vn('2026-08-22T12:00'));

    expect(prisma.formationMatch.deleteMany).toHaveBeenCalledWith({
      where: { session: { weekStart: { lt: vn('2026-06-27T12:00') } } },
    });
  });
});

/** Argument of `formationMatch.create` — declared so reading mock.calls does not leak `any`. */
interface CreateMatchArgs {
  data: {
    sessionId: string;
    matchIndex: number;
    slots: {
      create: {
        slotId: string;
        characterId: string | null;
        note: string | null;
      }[];
    };
  };
}

/** The battle day `saveFormation` writes to, as `battleSessions.findById` returns it. */
const SAVED_DAY = {
  id: 'session-thu',
  label: 'Thứ 5 · 20:30',
  dateTime: vn('2026-07-23T20:30').toISOString(),
  opponent: 'Thiên Nhẫn Giáo',
  isGuildWar: false,
  weekStart: WEEK_START.toISOString(),
  matchCount: 2,
};

describe('TeamBuilderService.saveFormation', () => {
  let service: TeamBuilderService;
  let tx: {
    battleSession: { updateMany: jest.Mock };
    formationMatch: {
      deleteMany: jest.Mock;
      create: jest.Mock<Promise<object>, [CreateMatchArgs]>;
    };
  };
  let prisma: {
    $transaction: jest.Mock;
    formationMatch: { deleteMany: jest.Mock };
  };
  let battleSessions: { findById: jest.Mock };
  let characters: { listIds: jest.Mock };

  beforeEach(() => {
    tx = {
      battleSession: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      formationMatch: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        create: jest
          .fn<Promise<object>, [CreateMatchArgs]>()
          .mockResolvedValue({}),
      },
    };
    prisma = {
      $transaction: jest.fn((run: (client: typeof tx) => unknown) => run(tx)),
      formationMatch: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    };
    characters = {
      listIds: jest.fn().mockResolvedValue(new Set(['char-1', 'char-2'])),
    };
    battleSessions = {
      findById: jest.fn().mockResolvedValue(SAVED_DAY),
    };

    service = new TeamBuilderService(
      prisma as unknown as PrismaService,
      battleSessions as unknown as BattleSessionsService,
      characters as unknown as CharactersService,
      guestsStub(),
      new FixedClock(WEDNESDAY),
    );
  });

  it('lưu hai trận thành hai FormationMatch, matchIndex 1 và 2', async () => {
    await service.saveFormation(GUILD, 'session-thu', {
      matches: [
        { slots: { 'team-1-pos-1': 'char-1' }, notes: {} },
        { slots: { 'team-1-pos-1': 'char-2' }, notes: {} },
      ],
      version: 0,
    });

    expect(tx.formationMatch.create).toHaveBeenCalledTimes(2);
    expect(tx.formationMatch.create.mock.calls[0][0].data).toEqual({
      sessionId: 'session-thu',
      matchIndex: 1,
      slots: {
        create: [
          {
            slotId: 'team-1-pos-1',
            characterId: 'char-1',
            guestId: null,
            note: null,
          },
        ],
      },
    });
    expect(tx.formationMatch.create.mock.calls[1][0].data.matchIndex).toBe(2);
  });

  it('xoá sạch đội hình cũ của ngày trước khi ghi lại', async () => {
    await service.saveFormation(GUILD, 'session-thu', {
      matches: [{ slots: {}, notes: {} }],
      version: 0,
    });

    expect(tx.formationMatch.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: 'session-thu' },
    });
  });

  it('lưu lại mảng một phần tử thì chỉ còn một trận', async () => {
    await service.saveFormation(GUILD, 'session-thu', {
      matches: [{ slots: {}, notes: {} }],
      version: 0,
    });

    expect(tx.formationMatch.create).toHaveBeenCalledTimes(1);
  });

  it('bỏ characterId không còn trong bảng Character', async () => {
    const result = await service.saveFormation(GUILD, 'session-thu', {
      matches: [
        {
          slots: { 'team-1-pos-1': 'char-1', 'team-1-pos-2': 'char-99' },
          notes: {},
        },
      ],
      version: 0,
    });

    expect(tx.formationMatch.create.mock.calls[0][0].data.slots.create).toEqual(
      [
        {
          slotId: 'team-1-pos-1',
          characterId: 'char-1',
          guestId: null,
          note: null,
        },
      ],
    );
    expect(result.matches).toEqual([
      { slots: { 'team-1-pos-1': 'char-1' }, notes: {} },
    ]);
  });

  it('ô chỉ có ghi chú mà chưa xếp ai vẫn được lưu', async () => {
    await service.saveFormation(GUILD, 'session-thu', {
      matches: [{ slots: {}, notes: { 'team-1-pos-4': 'chừa cho X' } }],
      version: 0,
    });

    expect(tx.formationMatch.create.mock.calls[0][0].data.slots.create).toEqual(
      [
        {
          slotId: 'team-1-pos-4',
          characterId: null,
          guestId: null,
          note: 'chừa cho X',
        },
      ],
    );
  });

  it('ô vừa có người vừa có ghi chú chỉ tạo một hàng', async () => {
    await service.saveFormation(GUILD, 'session-thu', {
      matches: [
        {
          slots: { 'team-1-pos-1': 'char-1' },
          notes: { 'team-1-pos-1': 'giữ buồng' },
        },
      ],
      version: 0,
    });

    expect(tx.formationMatch.create.mock.calls[0][0].data.slots.create).toEqual(
      [
        {
          slotId: 'team-1-pos-1',
          characterId: 'char-1',
          guestId: null,
          note: 'giữ buồng',
        },
      ],
    );
  });

  it('characterId không còn trong bang bị lọc nhưng ghi chú của ô đó vẫn giữ', async () => {
    const result = await service.saveFormation(GUILD, 'session-thu', {
      matches: [
        {
          slots: { 'team-1-pos-2': 'char-99' },
          notes: { 'team-1-pos-2': 'vào sau' },
        },
      ],
      version: 0,
    });

    expect(tx.formationMatch.create.mock.calls[0][0].data.slots.create).toEqual(
      [
        {
          slotId: 'team-1-pos-2',
          characterId: null,
          guestId: null,
          note: 'vào sau',
        },
      ],
    );
    expect(result.matches).toEqual([
      { slots: {}, notes: { 'team-1-pos-2': 'vào sau' } },
    ]);
  });

  it('gửi hai lần cùng payload cho cùng kết quả', async () => {
    const matches = [{ slots: { 'team-1-pos-1': 'char-1' }, notes: {} }];

    const first = await service.saveFormation(GUILD, 'session-thu', {
      matches: matches,
      version: 0,
    });
    const second = await service.saveFormation(GUILD, 'session-thu', {
      matches: matches,
      version: 0,
    });

    expect(second).toEqual(first);
  });

  it('đọc danh sách nhân vật bằng chính client của transaction', async () => {
    await service.saveFormation(GUILD, 'session-thu', {
      matches: [{ slots: {}, notes: {} }],
      version: 0,
    });

    expect(characters.listIds).toHaveBeenCalledWith(tx, GUILD);
  });

  it('trận vừa lưu chưa khoá — giờ đánh còn ở tương lai', async () => {
    const result = await service.saveFormation(GUILD, 'session-thu', {
      matches: [{ slots: {}, notes: {} }],
      version: 0,
    });

    expect(result.locked).toBe(false);
  });

  it('dọn đội hình quá hạn trên đường ghi, theo đồng hồ ứng dụng', async () => {
    await service.saveFormation(GUILD, 'session-thu', {
      matches: [{ slots: {}, notes: {} }],
      version: 0,
    });

    expect(prisma.formationMatch.deleteMany).toHaveBeenCalledWith({
      where: { session: { weekStart: { lt: vn('2026-05-27T12:00') } } },
    });
  });

  it('dọn TRƯỚC transaction để lưu xong rồi mới hỏng thì không thành 500', async () => {
    const order: string[] = [];
    prisma.formationMatch.deleteMany.mockImplementation(() => {
      order.push('purge');
      return Promise.resolve({ count: 0 });
    });
    prisma.$transaction.mockImplementation(
      (run: (client: typeof tx) => unknown) => {
        order.push('write');
        return run(tx);
      },
    );

    await service.saveFormation(GUILD, 'session-thu', {
      matches: [{ slots: {}, notes: {} }],
      version: 0,
    });

    expect(order).toEqual(['purge', 'write']);
  });

  it('ngày đã khoá thì không dọn gì cả — request bị từ chối là không đụng dữ liệu', async () => {
    battleSessions.findById.mockResolvedValue({
      ...SAVED_DAY,
      id: 'session-tue',
      label: 'Thứ 3 · 20:30',
      dateTime: vn('2026-07-21T20:30').toISOString(),
      opponent: null,
    });

    await expect(
      service.saveFormation(GUILD, 'session-tue', {
        matches: [{ slots: {}, notes: {} }],
        version: 0,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.formationMatch.deleteMany).not.toHaveBeenCalled();
  });

  it('không tìm thấy ngày đánh thì ném NotFoundException', async () => {
    battleSessions.findById.mockResolvedValue(null);

    await expect(
      service.saveFormation(GUILD, 'khong-co', {
        matches: [{ slots: {}, notes: {} }],
        version: 0,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('ngày đã qua giờ đánh thì ném ConflictException', async () => {
    battleSessions.findById.mockResolvedValue({
      ...SAVED_DAY,
      id: 'session-tue',
      label: 'Thứ 3 · 20:30',
      dateTime: vn('2026-07-21T20:30').toISOString(),
      opponent: null,
    });

    await expect(
      service.saveFormation(GUILD, 'session-tue', {
        matches: [{ slots: {}, notes: {} }],
        version: 0,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('thành viên bị xoá đúng lúc ghi thành 409, không phải 500', async () => {
    // The filter reads inside the transaction, but READ COMMITTED does not lock the rows read, so a
    // DELETE committing after `listIds` still breaks the insert's foreign key.
    tx.formationMatch.create.mockRejectedValue(
      Object.assign(new Error('Foreign key constraint failed'), {
        code: 'P2003',
      }),
    );

    await expect(
      service.saveFormation(GUILD, 'session-thu', {
        matches: [{ slots: { 'team-1-pos-1': 'char-1' }, notes: {} }],
        version: 0,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('lỗi database khác không bị nuốt thành 409', async () => {
    const failure = new Error('connection terminated');
    tx.formationMatch.create.mockRejectedValue(failure);

    await expect(
      service.saveFormation(GUILD, 'session-thu', {
        matches: [{ slots: { 'team-1-pos-1': 'char-1' }, notes: {} }],
        version: 0,
      }),
    ).rejects.toBe(failure);
  });

  describe('version', () => {
    const MATCH = { slots: {}, notes: {} };

    it('đúng version: tăng 1 rồi mới ghi, trả version mới', async () => {
      const result = await service.saveFormation(GUILD, 'session-thu', {
        matches: [MATCH],
        version: 3,
      });

      expect(tx.battleSession.updateMany).toHaveBeenCalledWith({
        where: { id: 'session-thu', formationVersion: 3 },
        data: { formationVersion: { increment: 1 } },
      });
      expect(result.version).toBe(4);
      expect(
        tx.battleSession.updateMany.mock.invocationCallOrder[0],
      ).toBeLessThan(tx.formationMatch.deleteMany.mock.invocationCallOrder[0]);
    });

    it('sai version: 412, không xoá gì', async () => {
      tx.battleSession.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.saveFormation(GUILD, 'session-thu', {
          matches: [MATCH],
          version: 2,
        }),
      ).rejects.toBeInstanceOf(PreconditionFailedException);
      expect(tx.formationMatch.deleteMany).not.toHaveBeenCalled();
      expect(tx.formationMatch.create).not.toHaveBeenCalled();
    });

    it('trận đã đánh + sai version: 409, không chạm version', async () => {
      battleSessions.findById.mockResolvedValue({
        ...SAVED_DAY,
        id: 'session-tue',
        dateTime: vn('2026-07-21T20:30').toISOString(),
      });

      await expect(
        service.saveFormation(GUILD, 'session-tue', {
          matches: [MATCH],
          version: 0,
        }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(tx.battleSession.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('số trận là trần trên của số đội hình', () => {
    it('từ chối lưu 2 đội hình cho ngày chỉ đánh 1 trận', async () => {
      battleSessions.findById.mockResolvedValue({
        ...SAVED_DAY,
        matchCount: 1,
      });

      await expect(
        service.saveFormation(GUILD, 'session-thu', {
          matches: [
            { slots: {}, notes: {} },
            { slots: {}, notes: {} },
          ],
          version: 0,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('cho lưu 1 đội hình cho ngày đánh 2 trận — cả hai trận dùng chung', async () => {
      const saved = await service.saveFormation(GUILD, 'session-thu', {
        matches: [{ slots: {}, notes: {} }],
        version: 0,
      });

      expect(saved.matches).toHaveLength(1);
      expect(saved.matchCount).toBe(2);
    });
  });

  describe('khách', () => {
    /**
     * Rebuild the service with a Guild that owns the given Guests.
     * @param guestIds - Ids the Guild's Guest list holds
     */
    function withGuests(guestIds: string[]): void {
      service = new TeamBuilderService(
        prisma as unknown as PrismaService,
        battleSessions as unknown as BattleSessionsService,
        characters as unknown as CharactersService,
        {
          listIds: jest.fn().mockResolvedValue(new Set(guestIds)),
        } as unknown as GuestsService,
        new FixedClock(WEDNESDAY),
      );
    }

    it('lưu khách của bang vào guestId, không vào characterId', async () => {
      withGuests(['g1']);

      await service.saveFormation(GUILD, 'session-thu', {
        matches: [{ slots: { 'team-1-pos-1': 'guest:g1' }, notes: {} }],
        version: 0,
      });

      expect(
        tx.formationMatch.create.mock.calls[0][0].data.slots.create,
      ).toEqual([
        {
          slotId: 'team-1-pos-1',
          characterId: null,
          guestId: 'g1',
          note: null,
        },
      ]);
    });

    it('bỏ khách không thuộc bang', async () => {
      withGuests(['g1']);

      const result = await service.saveFormation(GUILD, 'session-thu', {
        matches: [{ slots: { 'team-1-pos-1': 'guest:g-khac' }, notes: {} }],
        version: 0,
      });

      expect(result.matches).toEqual([{ slots: {}, notes: {} }]);
    });

    it('bỏ ô "guest:" không có id', async () => {
      withGuests(['g1']);

      const result = await service.saveFormation(GUILD, 'session-thu', {
        matches: [{ slots: { 'team-1-pos-1': 'guest:' }, notes: {} }],
        version: 0,
      });

      expect(result.matches).toEqual([{ slots: {}, notes: {} }]);
    });

    it('từ chối khách ở ngày Bang Chiến và không ghi gì', async () => {
      withGuests(['g1']);
      battleSessions.findById.mockResolvedValue({
        ...SAVED_DAY,
        isGuildWar: true,
      });

      await expect(
        service.saveFormation(GUILD, 'session-thu', {
          matches: [{ slots: { 'team-1-pos-1': 'guest:g1' }, notes: {} }],
          version: 0,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });
});

describe('TeamBuilderService.releaseCharacterFromSession', () => {
  // The caller hands over a whole session, so the fixture carries the fields `SAVED_DAY` leaves out.
  const THURSDAY_SESSION: BattleSession = {
    ...SAVED_DAY,
    deadline: vn('2026-07-23T10:00').toISOString(),
    isAttendanceClosed: false,
    canReopenAttendance: false,
    attendanceCount: 0,
    formationMatchCount: 0,
  };

  let service: TeamBuilderService;
  /** The transaction client the caller hands in — this method opens none of its own. */
  let tx: {
    formationSlot: { deleteMany: jest.Mock; updateMany: jest.Mock };
    battleSession: { update: jest.Mock };
    $queryRaw: jest.Mock;
  };
  let prisma: { $transaction: jest.Mock };

  beforeEach(() => {
    tx = {
      formationSlot: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      battleSession: { update: jest.fn().mockResolvedValue({}) },
      $queryRaw: jest.fn().mockResolvedValue([]),
    };
    prisma = { $transaction: jest.fn() };
    service = new TeamBuilderService(
      prisma as unknown as PrismaService,
      {} as unknown as BattleSessionsService,
      { listIds: jest.fn() } as unknown as CharactersService,
      guestsStub(),
      new FixedClock(WEDNESDAY),
    );
  });

  it('xoá ô không có ghi chú và gỡ người khỏi ô còn ghi chú, qua client được truyền vào', async () => {
    const released = await service.releaseCharacterFromSession(
      THURSDAY_SESSION,
      'char-1',
      tx as never,
    );

    // No transaction of its own: the caller owns the unit of work, so that recording "Không" and
    // emptying the cells land or fail together.
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.formationSlot.deleteMany).toHaveBeenCalledWith({
      where: {
        characterId: 'char-1',
        match: { sessionId: 'session-thu' },
        note: null,
      },
    });
    expect(tx.formationSlot.updateMany).toHaveBeenCalledWith({
      where: { characterId: 'char-1', match: { sessionId: 'session-thu' } },
      data: { characterId: null },
    });
    expect(released).toBe(2);
  });

  it('gỡ ít nhất một ô: tăng version qua client được truyền vào', async () => {
    await service.releaseCharacterFromSession(
      THURSDAY_SESSION,
      'char-1',
      tx as never,
    );

    expect(tx.battleSession.update).toHaveBeenCalledWith({
      where: { id: 'session-thu' },
      data: { formationVersion: { increment: 1 } },
    });
  });

  it('khoá dòng ngày TRƯỚC khi đụng vào các ô, cùng thứ tự với saveFormation', async () => {
    await service.releaseCharacterFromSession(
      THURSDAY_SESSION,
      'char-1',
      tx as never,
    );

    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.formationSlot.deleteMany.mock.invocationCallOrder[0],
    );
  });

  it('không gỡ ô nào: không tăng version', async () => {
    tx.formationSlot.deleteMany.mockResolvedValue({ count: 0 });
    tx.formationSlot.updateMany.mockResolvedValue({ count: 0 });

    const released = await service.releaseCharacterFromSession(
      THURSDAY_SESSION,
      'char-1',
      tx as never,
    );

    expect(released).toBe(0);
    expect(tx.battleSession.update).not.toHaveBeenCalled();
  });

  it('không đụng vào đội hình của trận đã đánh xong', async () => {
    const released = await service.releaseCharacterFromSession(
      {
        ...THURSDAY_SESSION,
        id: 'session-tue',
        dateTime: vn('2026-07-21T20:30').toISOString(),
      },
      'char-1',
      tx as never,
    );

    expect(released).toBe(0);
    expect(tx.formationSlot.deleteMany).not.toHaveBeenCalled();
    expect(tx.formationSlot.updateMany).not.toHaveBeenCalled();
    expect(tx.battleSession.update).not.toHaveBeenCalled();
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });
});

describe('TeamBuilderService.getSavedFormation', () => {
  let service: TeamBuilderService;
  let prisma: {
    formationMatch: { findMany: jest.Mock };
    teamName: { findMany: jest.Mock };
    teamColorChoice: { findMany: jest.Mock };
    teamIconChoice: { findMany: jest.Mock };
    teamNameVersion: { findUniqueOrThrow: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      formationMatch: {
        findMany: jest.fn().mockResolvedValue(FORMATION_MATCH_ROWS),
      },
      teamName: {
        findMany: jest.fn().mockResolvedValue([{ team: 1, name: 'Hổ Báo' }]),
      },
      teamColorChoice: { findMany: jest.fn().mockResolvedValue([]) },
      teamIconChoice: { findMany: jest.fn().mockResolvedValue([]) },
      teamNameVersion: {
        findUniqueOrThrow: jest
          .fn()
          .mockResolvedValue({ guildId: GUILD, version: 3 }),
      },
    };

    service = new TeamBuilderService(
      prisma as unknown as PrismaService,
      {} as BattleSessionsService,
      {} as CharactersService,
      guestsStub(),
      new FixedClock(WEDNESDAY),
    );
  });

  it('trả đội hình đã lưu của đúng ngày, mỗi trận theo thứ tự', async () => {
    const saved = await service.getSavedFormation(GUILD, 'session-sat');

    expect(prisma.formationMatch.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { sessionId: { in: ['session-sat'] } },
      }),
    );
    expect(saved.matches).toEqual([
      {
        slots: { 'team-1-pos-1': 'char-1' },
        notes: { 'team-1-pos-1': 'giữ buồng', 'team-1-pos-4': 'chừa cho X' },
      },
      { slots: { 'team-1-pos-1': 'char-2' }, notes: {} },
    ]);
  });

  it('kèm tên team, team chưa đặt tên không có khoá', async () => {
    const saved = await service.getSavedFormation(GUILD, 'session-sat');

    expect(saved.teamNames).toEqual({ '1': 'Hổ Báo' });
  });

  it('ngày chưa xếp thì không có trận nào', async () => {
    prisma.formationMatch.findMany.mockResolvedValue([]);

    const saved = await service.getSavedFormation(GUILD, 'session-tue');

    expect(saved.matches).toEqual([]);
  });
});

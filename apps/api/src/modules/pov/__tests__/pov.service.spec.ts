import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { GuildRole } from '@guild/shared/enums';

import { FixedClock, type CurrentMember } from '../../../common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { vn } from '../../../__tests__/vn-date';
import { BattleSessionsService } from '../../battle-sessions/battle-sessions.public';
import { CharactersService } from '../../characters/characters.public';
import { TeamBuilderService } from '../../team-builder/team-builder.public';
import { PovService } from '../pov.service';

const NOW = vn('2026-12-15T12:00');

const MEMBER: CurrentMember = { memberId: 'meo', role: GuildRole.MEMBER };
const ADMIN: CurrentMember = { memberId: 'sep', role: GuildRole.ADMIN };

const YOUTUBE = 'https://youtu.be/dQw4w9WgXcQ';
const DRIVE = 'https://drive.google.com/file/d/abc/view';

/**
 * A battle day as BattleSessionsService.findById returns it, trimmed to what PovService reads.
 * @param overrides - Fields to change
 * @returns The fake day
 */
function session(overrides: Record<string, unknown> = {}) {
  return {
    id: 'gw-2026-12-07',
    label: 'GW 13/12',
    dateTime: vn('2026-12-13T20:00').toISOString(),
    isGuildWar: true,
    opponent: null,
    matchCount: 2,
    ...overrides,
  };
}

/**
 * A scheduled day as BattleSessionsService.readStartedSessions returns it.
 * @param id - Session id
 * @param iso - Battle time, Vietnam clock
 * @param overrides - Fields to change
 * @returns The fake day
 */
function scheduled(
  id: string,
  iso: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    id,
    label: id === 'gw-2026-12-07' ? 'GW 13/12' : 'Scrim 10/12',
    dateTime: vn(iso),
    isGuildWar: false,
    matchCount: 2,
    opponent: null,
    ...overrides,
  };
}

/**
 * A stored POV row.
 * @param overrides - Fields to change
 * @returns The fake row
 */
function pov(overrides: Record<string, unknown> = {}) {
  return {
    id: 'pov-1',
    battleSessionId: 'gw-2026-12-07',
    matchIndex: 2,
    battleSession: {
      dateTime: vn('2026-12-13T20:00'),
      isGuildWar: true,
      matchCount: 2,
    },
    submitterId: 'meo',
    submitterName: 'Mèo Béo',
    guildClass: 'THAN_TUONG',
    teamNumber: 3,
    teamName: 'Hổ',
    url: YOUTUBE,
    submittedAt: vn('2026-12-13T22:00'),
    removedAt: null,
    removedReason: null,
    hiddenAt: null,
    hiddenById: null,
    ...overrides,
  };
}

describe('PovService', () => {
  let tx: { pov: { updateMany: jest.Mock; create: jest.Mock } };
  let prisma: {
    $transaction: jest.Mock;
    pov: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      groupBy: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    povView: { create: jest.Mock; findMany: jest.Mock };
  };
  let battleSessions: {
    findById: jest.Mock;
    readStartedSessions: jest.Mock;
    readStartedPage: jest.Mock;
  };
  let characters: { findById: jest.Mock };
  let teamBuilder: { teamOf: jest.Mock };
  let service: PovService;

  beforeEach(() => {
    tx = {
      pov: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        create: jest
          .fn()
          .mockImplementation((args: { data: Record<string, unknown> }) =>
            Promise.resolve(pov({ id: 'pov-new', ...args.data })),
          ),
      },
    };
    prisma = {
      // The array form runs the given queries together; the callback form gets the tx client.
      $transaction: jest.fn((arg: unknown) =>
        Array.isArray(arg)
          ? Promise.all(arg)
          : (arg as (client: unknown) => unknown)(tx),
      ),
      pov: {
        findUnique: jest.fn().mockResolvedValue(pov()),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        groupBy: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest
          .fn()
          .mockImplementation((args: { data: Record<string, unknown> }) =>
            Promise.resolve(pov(args.data)),
          ),
      },
      povView: {
        create: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    battleSessions = {
      findById: jest.fn().mockResolvedValue(session()),
      readStartedSessions: jest.fn().mockResolvedValue([]),
      readStartedPage: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    };
    characters = {
      findById: jest.fn((id: string) =>
        Promise.resolve(
          id === 'meo'
            ? { id: 'meo', name: 'Mèo Béo', guildClass: 'THAN_TUONG' }
            : { id, name: 'Sếp', guildClass: 'TO_VAN' },
        ),
      ),
    };
    teamBuilder = {
      teamOf: jest.fn().mockResolvedValue({ teamNumber: 3, teamName: 'Hổ' }),
    };
    service = new PovService(
      prisma as unknown as PrismaService,
      battleSessions as unknown as BattleSessionsService,
      characters as unknown as CharactersService,
      teamBuilder as unknown as TeamBuilderService,
      new FixedClock(NOW),
    );
  });

  describe('submit', () => {
    const INPUT = { sessionId: 'gw-2026-12-07', matchIndex: 2, url: YOUTUBE };

    it('thay POV đang hiện cũ rồi tạo POV mới trong một transaction, chụp tên, class, team', async () => {
      await expect(service.submit(MEMBER, INPUT)).resolves.toEqual({
        id: 'pov-new',
        sessionId: 'gw-2026-12-07',
        matchIndex: 2,
        matchLabel: 'GW 13/12 · trận 2',
        submitterName: 'Mèo Béo',
        guildClass: 'THAN_TUONG',
        teamNumber: 3,
        teamName: 'Hổ',
        submittedAt: NOW.toISOString(),
        label: 'VISIBLE',
        isMine: true,
      });

      const match = {
        battleSessionId: 'gw-2026-12-07',
        matchIndex: 2,
        submitterId: 'meo',
      };
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.pov.updateMany).toHaveBeenCalledWith({
        where: { ...match, removedAt: null },
        data: { removedAt: NOW, removedReason: 'REPLACED' },
      });
      expect(tx.pov.create).toHaveBeenCalledWith({
        include: expect.anything() as unknown,
        data: {
          ...match,
          submitterName: 'Mèo Béo',
          guildClass: 'THAN_TUONG',
          teamNumber: 3,
          teamName: 'Hổ',
          url: YOUTUBE,
          submittedAt: NOW,
        },
      });
      expect(tx.pov.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
        tx.pov.create.mock.invocationCallOrder[0],
      );
      expect(teamBuilder.teamOf).toHaveBeenCalledWith(
        'gw-2026-12-07',
        2,
        'meo',
      );
    });

    it('không có ô trong đội hình trận đó thì team để trống (Ngoài đội hình)', async () => {
      teamBuilder.teamOf.mockResolvedValue(null);

      const row = await service.submit(MEMBER, INPUT);

      expect(row.teamNumber).toBeNull();
      expect(row.teamName).toBeNull();
      expect(tx.pov.create).toHaveBeenCalledWith({
        include: expect.anything() as unknown,
        data: expect.objectContaining({
          teamNumber: null,
          teamName: null,
        }) as unknown,
      });
    });

    it('người nộp không còn là thành viên thì từ chối, không lưu gì', async () => {
      characters.findById.mockResolvedValue(null);

      await expect(service.submit(MEMBER, INPUT)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('ngày đánh không tồn tại thì báo không tìm thấy', async () => {
      battleSessions.findById.mockResolvedValue(null);

      await expect(service.submit(MEMBER, INPUT)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('trận vượt quá số trận của ngày thì từ chối', async () => {
      battleSessions.findById.mockResolvedValue(session({ matchCount: 1 }));

      await expect(service.submit(MEMBER, INPUT)).rejects.toThrow(
        'Ngày đánh này không có trận đó.',
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('trận chưa bắt đầu thì từ chối', async () => {
      battleSessions.findById.mockResolvedValue(
        session({ dateTime: vn('2026-12-15T20:00').toISOString() }),
      );

      await expect(service.submit(MEMBER, INPUT)).rejects.toThrow(
        'Trận chưa bắt đầu, chưa nộp được POV.',
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('đúng giờ đánh đã tính là bắt đầu', async () => {
      battleSessions.findById.mockResolvedValue(
        session({ dateTime: NOW.toISOString() }),
      );

      await expect(service.submit(MEMBER, INPUT)).resolves.toMatchObject({
        id: 'pov-new',
      });
    });

    it('hai lần nộp cùng lúc đụng unique index thì báo xung đột', async () => {
      tx.pov.create.mockRejectedValue({ code: 'P2002' });

      await expect(service.submit(MEMBER, INPUT)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });

  describe('recentMatches', () => {
    it('đọc ngày đã bắt đầu trong 2 tuần, mỗi trận một lựa chọn, mới nhất ở trên, ngày một trận không ghi số trận', async () => {
      battleSessions.readStartedSessions.mockResolvedValue([
        scheduled('gw-2026-12-07', '2026-12-13T20:00', { isGuildWar: true }),
        scheduled('scrim-1', '2026-12-10T20:30', { matchCount: 1 }),
      ]);

      await expect(service.recentMatches('')).resolves.toEqual([
        {
          sessionId: 'gw-2026-12-07',
          matchIndex: 2,
          label: 'GW 13/12 · trận 2',
        },
        {
          sessionId: 'gw-2026-12-07',
          matchIndex: 1,
          label: 'GW 13/12 · trận 1',
        },
        { sessionId: 'scrim-1', matchIndex: 1, label: 'Scrim 10/12' },
      ]);
      expect(battleSessions.readStartedSessions).toHaveBeenCalledWith(
        vn('2026-12-01T12:00'),
      );
    });

    it('lọc theo chữ đang gõ, không phân biệt hoa thường và khoảng trắng thừa', async () => {
      battleSessions.readStartedSessions.mockResolvedValue([
        scheduled('gw-2026-12-07', '2026-12-13T20:00', { isGuildWar: true }),
        scheduled('scrim-1', '2026-12-10T20:30'),
      ]);

      const choices = await service.recentMatches('  gw 13 ');

      expect(choices.map((choice) => choice.label)).toEqual([
        'GW 13/12 · trận 2',
        'GW 13/12 · trận 1',
      ]);
    });

    it('gõ "trận 1" vẫn tìm thấy ngày một trận dù nhãn không ghi số trận', async () => {
      battleSessions.readStartedSessions.mockResolvedValue([
        scheduled('gw-2026-12-07', '2026-12-13T20:00', { isGuildWar: true }),
        scheduled('scrim-1', '2026-12-10T20:30', { matchCount: 1 }),
      ]);

      const choices = await service.recentMatches('trận 1');

      expect(choices.map((choice) => choice.label)).toEqual([
        'GW 13/12 · trận 1',
        'Scrim 10/12',
      ]);
    });

    it('trả tối đa 25 lựa chọn', async () => {
      battleSessions.readStartedSessions.mockResolvedValue(
        Array.from({ length: 14 }, (_unused, index) =>
          scheduled(`s${index}`, '2026-12-10T20:30'),
        ),
      );

      await expect(service.recentMatches('')).resolves.toHaveLength(25);
    });
  });

  describe('listDays', () => {
    const FIRST_PAGE = {
      page: 1,
      pageSize: 10,
      q: '',
      kind: 'all',
      hasPov: false,
    } as const;
    const DAYS = [
      scheduled('gw-2026-12-07', '2026-12-13T20:00', { isGuildWar: true }),
      scheduled('scrim-1', '2026-12-10T20:30', { opponent: 'Bang ABC' }),
    ];

    beforeEach(() => {
      battleSessions.readStartedPage.mockResolvedValue({
        items: DAYS,
        total: 12,
      });
      prisma.pov.groupBy.mockResolvedValue([
        { battleSessionId: 'gw-2026-12-07', _count: { _all: 4 } },
      ]);
    });

    it('trả một trang ngày đã bắt đầu, mới nhất ở trên, kèm số POV và tổng', async () => {
      await expect(service.listDays(MEMBER, FIRST_PAGE)).resolves.toEqual({
        items: [
          {
            sessionId: 'gw-2026-12-07',
            label: 'GW 13/12',
            dateTime: vn('2026-12-13T20:00').toISOString(),
            isGuildWar: true,
            opponent: null,
            matchCount: 2,
            povCount: 4,
          },
          {
            sessionId: 'scrim-1',
            label: 'Scrim 10/12',
            dateTime: vn('2026-12-10T20:30').toISOString(),
            isGuildWar: false,
            opponent: 'Bang ABC',
            matchCount: 2,
            povCount: 0,
          },
        ],
        total: 12,
        page: 1,
        pageSize: 10,
      });
    });

    it('đọc đúng trang từ module lịch đánh, chưa lọc gì', async () => {
      await service.listDays(MEMBER, {
        ...FIRST_PAGE,
        page: 3,
        pageSize: 20,
      });

      expect(battleSessions.readStartedPage).toHaveBeenCalledWith({
        skip: 40,
        take: 20,
        opponent: null,
        isGuildWar: null,
        onlyIds: null,
      });
    });

    it('thành viên chỉ đếm POV đang hiện và chưa bị ẩn, chỉ cho ngày của trang', async () => {
      await service.listDays(MEMBER, FIRST_PAGE);

      expect(prisma.pov.groupBy).toHaveBeenCalledWith({
        by: ['battleSessionId'],
        where: {
          battleSessionId: { in: ['gw-2026-12-07', 'scrim-1'] },
          removedAt: null,
          hiddenAt: null,
        },
        _count: { _all: true },
      });
    });

    it('Admin đếm cả POV đã ẩn', async () => {
      await service.listDays(ADMIN, FIRST_PAGE);

      expect(prisma.pov.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            battleSessionId: { in: ['gw-2026-12-07', 'scrim-1'] },
            removedAt: null,
          },
        }),
      );
    });

    it('q cắt khoảng trắng đã làm ở boundary, truyền nguyên cho lịch đánh làm đối thủ', async () => {
      await service.listDays(MEMBER, { ...FIRST_PAGE, q: 'abc' });

      expect(battleSessions.readStartedPage).toHaveBeenCalledWith(
        expect.objectContaining({ opponent: 'abc' }),
      );
    });

    it.each([
      ['all', null],
      ['gw', true],
      ['scrim', false],
    ] as const)('kind %s đọc isGuildWar %s', async (kind, isGuildWar) => {
      await service.listDays(MEMBER, { ...FIRST_PAGE, kind });

      expect(battleSessions.readStartedPage).toHaveBeenCalledWith(
        expect.objectContaining({ isGuildWar }),
      );
    });

    it('hasPov của thành viên chỉ tính POV đang hiện và chưa ẩn, rồi giới hạn ngày theo id đó', async () => {
      prisma.pov.groupBy.mockResolvedValueOnce([
        { battleSessionId: 'gw-2026-12-07' },
      ]);

      await service.listDays(MEMBER, { ...FIRST_PAGE, hasPov: true });

      expect(prisma.pov.groupBy).toHaveBeenNthCalledWith(1, {
        by: ['battleSessionId'],
        where: { removedAt: null, hiddenAt: null },
      });
      expect(battleSessions.readStartedPage).toHaveBeenCalledWith(
        expect.objectContaining({ onlyIds: ['gw-2026-12-07'] }),
      );
    });

    it('hasPov của Admin tính cả POV đã ẩn', async () => {
      prisma.pov.groupBy.mockResolvedValueOnce([
        { battleSessionId: 'scrim-1' },
      ]);

      await service.listDays(ADMIN, { ...FIRST_PAGE, hasPov: true });

      expect(prisma.pov.groupBy).toHaveBeenNthCalledWith(1, {
        by: ['battleSessionId'],
        where: { removedAt: null },
      });
      expect(battleSessions.readStartedPage).toHaveBeenCalledWith(
        expect.objectContaining({ onlyIds: ['scrim-1'] }),
      );
    });

    it('hasPov mà chưa ngày nào có POV truyền danh sách rỗng, không phải không giới hạn', async () => {
      prisma.pov.groupBy.mockResolvedValueOnce([]);

      await service.listDays(MEMBER, { ...FIRST_PAGE, hasPov: true });

      expect(battleSessions.readStartedPage).toHaveBeenCalledWith(
        expect.objectContaining({ onlyIds: [] }),
      );
    });

    it('trang vượt trang cuối trả không dòng nào kèm tổng thật', async () => {
      battleSessions.readStartedPage.mockResolvedValue({
        items: [],
        total: 12,
      });

      await expect(
        service.listDays(MEMBER, { ...FIRST_PAGE, page: 9 }),
      ).resolves.toEqual({ items: [], total: 12, page: 9, pageSize: 10 });
    });
  });

  describe('listDay', () => {
    it('nhóm POV theo trận, có nhãn và isMine, không có link', async () => {
      prisma.pov.findMany.mockResolvedValue([
        pov({
          id: 'a',
          matchIndex: 1,
          submitterId: 'cun',
          submitterName: 'Cún',
        }),
        pov({ id: 'b', matchIndex: 2 }),
      ]);

      const detail = await service.listDay(MEMBER, 'gw-2026-12-07');

      expect(detail.day).toEqual({
        sessionId: 'gw-2026-12-07',
        label: 'GW 13/12',
        dateTime: vn('2026-12-13T20:00').toISOString(),
        isGuildWar: true,
        opponent: null,
        matchCount: 2,
        povCount: 2,
      });
      expect(
        detail.matches.map((match) => ({
          matchIndex: match.matchIndex,
          povs: match.povs.map((row) => [row.id, row.label, row.isMine]),
        })),
      ).toEqual([
        { matchIndex: 1, povs: [['a', 'VISIBLE', false]] },
        { matchIndex: 2, povs: [['b', 'VISIBLE', true]] },
      ]);
      expect(JSON.stringify(detail)).not.toContain(YOUTUBE);
      expect(prisma.pov.findMany).toHaveBeenCalledWith({
        where: {
          battleSessionId: 'gw-2026-12-07',
          removedAt: null,
          hiddenAt: null,
        },
        include: expect.anything() as unknown,
        orderBy: { submittedAt: 'asc' },
      });
    });

    it('trận chưa có POV vẫn có nhóm rỗng', async () => {
      const detail = await service.listDay(MEMBER, 'gw-2026-12-07');

      expect(detail.matches).toEqual([
        { matchIndex: 1, povs: [] },
        { matchIndex: 2, povs: [] },
      ]);
    });

    it('Admin thấy mọi POV kèm nhãn ẩn, thay, xoá; chỉ đếm POV đang hiện', async () => {
      prisma.pov.findMany.mockResolvedValue([
        pov({ id: 'hidden', hiddenAt: NOW }),
        pov({ id: 'replaced', removedAt: NOW, removedReason: 'REPLACED' }),
        pov({
          id: 'deleted',
          removedAt: NOW,
          removedReason: 'DELETED',
          hiddenAt: NOW,
        }),
      ]);

      const detail = await service.listDay(ADMIN, 'gw-2026-12-07');

      expect(prisma.pov.findMany).toHaveBeenCalledWith({
        where: { battleSessionId: 'gw-2026-12-07' },
        orderBy: { submittedAt: 'asc' },
        include: expect.anything() as unknown,
      });
      expect(detail.matches[1].povs.map((row) => row.label)).toEqual([
        'HIDDEN',
        'REPLACED',
        'DELETED',
      ]);
      expect(detail.day.povCount).toBe(1);
    });

    it('ngày đánh không tồn tại thì báo không tìm thấy', async () => {
      battleSessions.findById.mockResolvedValue(null);

      await expect(service.listDay(MEMBER, 'missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('ngày đánh chưa bắt đầu thì từ chối', async () => {
      battleSessions.findById.mockResolvedValue(
        session({ dateTime: vn('2026-12-19T20:00').toISOString() }),
      );

      await expect(
        service.listDay(MEMBER, 'gw-2026-12-14'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.pov.findMany).not.toHaveBeenCalled();
    });
  });

  describe('open', () => {
    it('POV đang hiện: ghi một lượt xem kèm tên người xem, trả link và URL nhúng YouTube', async () => {
      await expect(service.open(MEMBER, 'pov-1')).resolves.toEqual({
        status: 'OK',
        pov: expect.objectContaining({
          id: 'pov-1',
          label: 'VISIBLE',
        }) as unknown,
        url: YOUTUBE,
        embedUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      });
      expect(prisma.povView.create).toHaveBeenCalledWith({
        data: {
          povId: 'pov-1',
          viewerId: 'meo',
          viewerName: 'Mèo Béo',
          viewedAt: NOW,
        },
      });
    });

    it('link không phải YouTube thì không có URL nhúng', async () => {
      prisma.pov.findUnique.mockResolvedValue(pov({ url: DRIVE }));

      await expect(service.open(MEMBER, 'pov-1')).resolves.toMatchObject({
        status: 'OK',
        url: DRIVE,
        embedUrl: null,
      });
    });

    it.each([
      ['đã ẩn', { hiddenAt: NOW }, { status: 'HIDDEN' }],
      [
        'đã xoá',
        { removedAt: NOW, removedReason: 'DELETED' },
        { status: 'DELETED' },
      ],
    ])(
      'POV %s: thành viên chỉ nhận trạng thái, không có link, không ghi view',
      async (_name, fields, expected) => {
        prisma.pov.findUnique.mockResolvedValue(pov(fields));

        await expect(service.open(MEMBER, 'pov-1')).resolves.toEqual(expected);
        expect(prisma.povView.create).not.toHaveBeenCalled();
      },
    );

    it('POV đã bị thay: trả id POV đang hiện của người đó cho trận đó, không ghi view', async () => {
      prisma.pov.findUnique.mockResolvedValue(
        pov({ removedAt: NOW, removedReason: 'REPLACED' }),
      );
      prisma.pov.findFirst.mockResolvedValue({ id: 'pov-2' });

      await expect(service.open(MEMBER, 'pov-1')).resolves.toEqual({
        status: 'REPLACED',
        currentPovId: 'pov-2',
      });
      expect(prisma.pov.findFirst).toHaveBeenCalledWith({
        where: {
          battleSessionId: 'gw-2026-12-07',
          matchIndex: 2,
          submitterId: 'meo',
          removedAt: null,
        },
        select: { id: true },
      });
      expect(prisma.povView.create).not.toHaveBeenCalled();
    });

    it('POV đã bị thay mà người nộp đã rời guild: không có POV đang hiện', async () => {
      prisma.pov.findUnique.mockResolvedValue(
        pov({ removedAt: NOW, removedReason: 'REPLACED', submitterId: null }),
      );

      await expect(service.open(MEMBER, 'pov-1')).resolves.toEqual({
        status: 'REPLACED',
        currentPovId: null,
      });
      expect(prisma.pov.findFirst).not.toHaveBeenCalled();
    });

    it.each([
      ['đã ẩn', { hiddenAt: NOW }, 'HIDDEN'],
      ['đã xoá', { removedAt: NOW, removedReason: 'DELETED' }, 'DELETED'],
      ['đã bị thay', { removedAt: NOW, removedReason: 'REPLACED' }, 'REPLACED'],
    ])(
      'Admin mở POV %s vẫn nhận link và lượt mở được ghi',
      async (_name, fields, label) => {
        prisma.pov.findUnique.mockResolvedValue(pov(fields));

        await expect(service.open(ADMIN, 'pov-1')).resolves.toMatchObject({
          status: 'OK',
          url: YOUTUBE,
          pov: { label, isMine: false },
        });
        expect(prisma.povView.create).toHaveBeenCalledWith({
          data: {
            povId: 'pov-1',
            viewerId: 'sep',
            viewerName: 'Sếp',
            viewedAt: NOW,
          },
        });
      },
    );

    it('POV không tồn tại thì báo không tìm thấy', async () => {
      prisma.pov.findUnique.mockResolvedValue(null);

      await expect(service.open(MEMBER, 'missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('người xem không còn là thành viên thì từ chối, không ghi view', async () => {
      characters.findById.mockResolvedValue(null);

      await expect(service.open(MEMBER, 'pov-1')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.povView.create).not.toHaveBeenCalled();
    });
  });

  describe('insight', () => {
    /**
     * A stored view.
     * @param viewerId - Who opened the POV
     * @param viewerName - Their name at that moment
     * @param iso - When, Vietnam clock
     * @returns The fake view
     */
    function view(viewerId: string, viewerName: string, iso: string) {
      return { viewerId, viewerName, viewedAt: vn(iso) };
    }

    it('gom view theo người xem: số lần, tên lần gần nhất, mới nhất ở trên', async () => {
      // The service asks for newest first; the fake answers in that order.
      prisma.povView.findMany.mockResolvedValue([
        view('b', 'Bình mới', '2026-12-14T21:00'),
        view('a', 'An', '2026-12-14T20:00'),
        view('b', 'Bình cũ', '2026-12-14T19:00'),
        view('b', 'Bình cũ', '2026-12-14T18:00'),
      ]);

      const result = await service.insight(MEMBER, 'pov-1');

      expect(prisma.povView.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { povId: 'pov-1' },
          orderBy: { viewedAt: 'desc' },
        }),
      );
      expect(result).toEqual({
        povId: 'pov-1',
        lines: [
          {
            viewerName: 'Bình mới',
            views: 3,
            lastViewedAt: vn('2026-12-14T21:00').toISOString(),
          },
          {
            viewerName: 'An',
            views: 1,
            lastViewedAt: vn('2026-12-14T20:00').toISOString(),
          },
        ],
      });
    });

    it('POV chưa ai xem thì danh sách rỗng', async () => {
      await expect(service.insight(MEMBER, 'pov-1')).resolves.toEqual({
        povId: 'pov-1',
        lines: [],
      });
    });

    it('Admin xem được Insight của POV người khác', async () => {
      await expect(service.insight(ADMIN, 'pov-1')).resolves.toEqual({
        povId: 'pov-1',
        lines: [],
      });
    });

    it('thành viên khác bị từ chối, không đọc log', async () => {
      const other: CurrentMember = { memberId: 'kha', role: GuildRole.MEMBER };

      await expect(service.insight(other, 'pov-1')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.povView.findMany).not.toHaveBeenCalled();
    });

    it('POV đã bị thay vẫn đọc được log cũ', async () => {
      prisma.pov.findUnique.mockResolvedValue(
        pov({ removedAt: NOW, removedReason: 'REPLACED' }),
      );
      prisma.povView.findMany.mockResolvedValue([
        view('a', 'An', '2026-12-14T20:00'),
      ]);

      const result = await service.insight(MEMBER, 'pov-1');

      expect(result.lines).toHaveLength(1);
    });

    it('POV không tồn tại thì báo không tìm thấy', async () => {
      prisma.pov.findUnique.mockResolvedValue(null);

      await expect(service.insight(MEMBER, 'missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('listMine', () => {
    const FIRST_PAGE = { page: 1, pageSize: 10, kind: 'all' } as const;
    const MINE = { submitterId: 'meo', removedAt: null };

    it('đọc một trang POV đang hiện của người gọi, gồm POV bị ẩn kèm nhãn, kèm tổng', async () => {
      prisma.pov.findMany.mockResolvedValue([
        pov({ id: 'a', hiddenAt: NOW }),
        pov({ id: 'b' }),
      ]);
      prisma.pov.count.mockResolvedValue(2);

      const page = await service.listMine(MEMBER, FIRST_PAGE);

      expect(prisma.pov.count).toHaveBeenCalledWith({ where: MINE });
      expect(page).toMatchObject({ total: 2, page: 1, pageSize: 10 });
      expect(page.items.map((row) => [row.id, row.label, row.isMine])).toEqual([
        ['a', 'HIDDEN', true],
        ['b', 'VISIBLE', true],
      ]);
      expect(page.items[0]).not.toHaveProperty('url');
    });

    it('cắt trang trong DB, mới nhất ở trên, cùng giờ nộp thì id lớn hơn ở trên', async () => {
      await service.listMine(MEMBER, {
        ...FIRST_PAGE,
        page: 3,
        pageSize: 20,
      });

      expect(prisma.pov.findMany).toHaveBeenCalledWith({
        where: MINE,
        orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        skip: 40,
        take: 20,
        include: expect.anything() as unknown,
      });
    });

    it.each([
      ['gw', true],
      ['scrim', false],
    ] as const)(
      'kind %s lọc qua ngày đánh của POV cho cả trang lẫn tổng',
      async (kind, isGuildWar) => {
        const where = { ...MINE, battleSession: { isGuildWar } };

        await service.listMine(MEMBER, { ...FIRST_PAGE, kind });

        expect(prisma.pov.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ where }),
        );
        expect(prisma.pov.count).toHaveBeenCalledWith({ where });
      },
    );

    it('đọc trang và tổng trong cùng một transaction', async () => {
      await service.listMine(MEMBER, FIRST_PAGE);

      expect(prisma.$transaction).toHaveBeenCalledWith([
        expect.anything(),
        expect.anything(),
      ]);
    });

    it('trang vượt trang cuối trả không dòng nào kèm tổng thật', async () => {
      prisma.pov.findMany.mockResolvedValue([]);
      prisma.pov.count.mockResolvedValue(11);

      await expect(
        service.listMine(MEMBER, { ...FIRST_PAGE, page: 9 }),
      ).resolves.toEqual({ items: [], total: 11, page: 9, pageSize: 10 });
    });
  });

  describe('remove', () => {
    it('người nộp xoá mềm POV của mình: ghi removedAt và DELETED, không xoá row hay log', async () => {
      await service.remove(MEMBER, 'pov-1');

      expect(prisma.pov.updateMany).toHaveBeenCalledWith({
        where: { id: 'pov-1', removedAt: null },
        data: { removedAt: NOW, removedReason: 'DELETED' },
      });
    });

    it('người nộp xoá được POV đã bị Admin ẩn', async () => {
      prisma.pov.findUnique.mockResolvedValue(pov({ hiddenAt: NOW }));

      await service.remove(MEMBER, 'pov-1');

      expect(prisma.pov.updateMany).toHaveBeenCalledTimes(1);
    });

    it('Admin không xoá được POV của người khác', async () => {
      await expect(service.remove(ADMIN, 'pov-1')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.pov.updateMany).not.toHaveBeenCalled();
    });

    it('POV đã bị thay hoặc đã xoá thì báo không tìm thấy', async () => {
      prisma.pov.findUnique.mockResolvedValue(
        pov({ removedAt: NOW, removedReason: 'REPLACED' }),
      );

      await expect(service.remove(MEMBER, 'pov-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.pov.updateMany).not.toHaveBeenCalled();
    });

    it('POV bị thay giữa lúc đọc và ghi thì báo không tìm thấy, không ghi đè REPLACED', async () => {
      prisma.pov.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.remove(MEMBER, 'pov-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('POV không tồn tại thì báo không tìm thấy', async () => {
      prisma.pov.findUnique.mockResolvedValue(null);

      await expect(service.remove(MEMBER, 'x')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('nộp lại sau khi xoá tạo POV mới, POV cũ không bị thay vì đã gỡ', async () => {
      await service.remove(MEMBER, 'pov-1');
      const created = await service.submit(MEMBER, {
        sessionId: 'gw-2026-12-07',
        matchIndex: 2,
        url: YOUTUBE,
      });

      expect(created.id).toBe('pov-new');
      expect(tx.pov.updateMany).toHaveBeenCalledWith({
        where: {
          battleSessionId: 'gw-2026-12-07',
          matchIndex: 2,
          submitterId: 'meo',
          removedAt: null,
        },
        data: { removedAt: NOW, removedReason: 'REPLACED' },
      });
      expect(tx.pov.create).toHaveBeenCalledTimes(1);
      // Insight is per POV id: the new row has no views.
      prisma.povView.findMany.mockResolvedValue([]);
      prisma.pov.findUnique.mockResolvedValue(pov({ id: 'pov-new' }));
      await expect(service.insight(MEMBER, 'pov-new')).resolves.toEqual({
        povId: 'pov-new',
        lines: [],
      });
      expect(prisma.povView.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { povId: 'pov-new' } }),
      );
    });
  });

  describe('setHidden', () => {
    it('Admin ẩn: ghi hiddenAt và hiddenById, trả nhãn HIDDEN', async () => {
      const row = await service.setHidden(ADMIN, 'pov-1', true);

      expect(prisma.pov.update).toHaveBeenCalledWith({
        where: { id: 'pov-1' },
        include: expect.anything() as unknown,
        data: { hiddenAt: NOW, hiddenById: 'sep' },
      });
      expect(row.label).toBe('HIDDEN');
    });

    it('Admin hiện lại: xoá hiddenAt và hiddenById', async () => {
      prisma.pov.findUnique.mockResolvedValue(
        pov({ hiddenAt: NOW, hiddenById: 'sep' }),
      );

      const row = await service.setHidden(ADMIN, 'pov-1', false);

      expect(prisma.pov.update).toHaveBeenCalledWith({
        where: { id: 'pov-1' },
        include: expect.anything() as unknown,
        data: { hiddenAt: null, hiddenById: null },
      });
      expect(row.label).toBe('VISIBLE');
    });

    it('đã ở trạng thái yêu cầu thì không ghi lại', async () => {
      prisma.pov.findUnique.mockResolvedValue(
        pov({ hiddenAt: NOW, hiddenById: 'sep' }),
      );

      await service.setHidden(ADMIN, 'pov-1', true);

      expect(prisma.pov.update).not.toHaveBeenCalled();
    });

    it('thành viên thường, kể cả người nộp, bị từ chối', async () => {
      await expect(
        service.setHidden(MEMBER, 'pov-1', true),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.pov.update).not.toHaveBeenCalled();
    });

    it('POV không tồn tại thì báo không tìm thấy', async () => {
      prisma.pov.findUnique.mockResolvedValue(null);

      await expect(service.setHidden(ADMIN, 'x', true)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});

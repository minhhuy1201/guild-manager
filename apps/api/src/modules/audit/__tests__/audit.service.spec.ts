import { Logger } from '@nestjs/common';
import { AuditResult, AuditSource, GuildRole } from '@guild/shared/enums';
import { AUDIT_RETENTION_DAYS, type AuditQuery } from '@guild/shared/schemas';

import type { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit.service';

const NOW = new Date('2026-12-20T05:00:00.000Z');

/**
 * Build the service over a stubbed database.
 * @param overrides - Replacements for the stubbed calls
 * @returns The service and the stubs
 */
function make(overrides: { create?: jest.Mock } = {}) {
  const prisma = {
    auditEntry: {
      create: overrides.create ?? jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn().mockResolvedValue({ count: 3 }),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    character: {
      findUnique: jest.fn().mockResolvedValue({ name: 'Mèo Béo' }),
    },
    guild: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const service = new AuditService(prisma as unknown as PrismaService, {
    now: () => NOW,
  });

  return { service, prisma };
}

const ENTRY = {
  actor: { discordId: '111', role: GuildRole.MANAGER, memberId: 'm1' },
  guildId: 'giang-ho',
  source: AuditSource.WEB,
  action: 'PATCH /api/characters/:id',
  result: AuditResult.SUCCESS,
};

describe('AuditService.record', () => {
  afterEach(() => jest.restoreAllMocks());

  it('ghi dòng với giờ của Clock, tên tra từ hồ sơ, và xoá bí mật khỏi dữ liệu', async () => {
    const { service, prisma } = make();

    await service.record({
      ...ENTRY,
      payload: { name: 'X', accessToken: 'abc' },
    });

    const [{ data }] = prisma.auditEntry.create.mock.calls[0] as [
      { data: unknown },
    ];
    expect(data).toMatchObject({
      at: NOW,
      actorName: 'Mèo Béo',
      payload: { name: 'X', accessToken: '[redacted]' },
    });
  });

  it('giữ giờ người gọi đưa, để hai dòng của một sự kiện cùng giờ', async () => {
    const { service, prisma } = make();
    const at = new Date('2026-01-02T03:04:05.000Z');

    await service.record({ ...ENTRY, at });

    const [{ data }] = prisma.auditEntry.create.mock.calls[0] as [
      { data: { at: Date } },
    ];
    expect(data.at).toEqual(at);
  });

  it('không tra tên khi người gọi đã đưa tên', async () => {
    const { service, prisma } = make();

    await service.record({
      ...ENTRY,
      actor: { ...ENTRY.actor, name: 'Tên sẵn' },
    });

    expect(prisma.character.findUnique).not.toHaveBeenCalled();
  });

  it('ghi thất bại thì không ném, chỉ log lỗi', async () => {
    const error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const { service } = make({
      create: jest.fn().mockRejectedValue(new Error('db down')),
    });

    await expect(service.record(ENTRY)).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
  });
});

describe('AuditService.sweep', () => {
  it('xoá dòng cũ hơn 365 ngày và báo số dòng', async () => {
    const { service, prisma } = make();

    await expect(service.sweep(NOW)).resolves.toBe(3);

    const cutoff = new Date(
      NOW.getTime() - AUDIT_RETENTION_DAYS * 24 * 60 * 60 * 1000,
    );
    expect(prisma.auditEntry.deleteMany).toHaveBeenCalledWith({
      where: { at: { lt: cutoff } },
    });
  });
});

describe('AuditService.record (actor name)', () => {
  it('không có hồ sơ thì lấy Discord ID làm tên: admin cứu hộ', async () => {
    const { service, prisma } = make();
    prisma.character.findUnique.mockResolvedValue(null);

    await service.record(ENTRY);

    const [{ data }] = prisma.auditEntry.create.mock.calls[0] as [
      { data: { actorName: string } },
    ];
    expect(data.actorName).toBe('111');
  });
});

describe('AuditService.page', () => {
  const QUERY: AuditQuery = {
    page: 2,
    pageSize: 10,
    actor: '',
    action: '',
    from: '',
    to: '',
    guildId: '',
  };

  const ROW = {
    id: 'e1',
    at: NOW,
    actorDiscordId: '111',
    actorName: 'Mèo Béo',
    actorRole: GuildRole.MANAGER,
    actorMemberId: 'm1',
    guildId: 'giang-ho',
    source: AuditSource.WEB,
    action: 'PATCH /api/characters/:id',
    targetId: null,
    payload: null,
    before: null,
    after: null,
    result: AuditResult.SUCCESS,
  };

  it('trang mới nhất trước, kèm tên bang và phân trang', async () => {
    const { service, prisma } = make();
    prisma.auditEntry.findMany.mockResolvedValue([
      ROW,
      { ...ROW, id: 'e2', guildId: null },
    ]);
    prisma.auditEntry.count.mockResolvedValue(12);
    prisma.guild.findMany.mockResolvedValue([
      { id: 'giang-ho', name: 'Mèo Mập Giang Hồ' },
    ]);

    const page = await service.page('giang-ho', QUERY);

    expect(prisma.auditEntry.findMany).toHaveBeenCalledWith({
      where: { guildId: 'giang-ho' },
      orderBy: [{ at: 'desc' }, { id: 'desc' }],
      skip: 10,
      take: 10,
    });
    expect(page).toMatchObject({ total: 12, page: 2, pageSize: 10 });
    expect(page.items.map((item) => item.guildName)).toEqual([
      'Mèo Mập Giang Hồ',
      null,
    ]);
  });

  it('guildId null thì không lọc bang', async () => {
    const { service, prisma } = make();

    await service.page(null, QUERY);

    expect(prisma.auditEntry.count).toHaveBeenCalledWith({ where: {} });
  });

  it('lọc người làm theo tên hoặc Discord ID, hành động không phân biệt hoa thường', async () => {
    const { service, prisma } = make();

    await service.page(null, { ...QUERY, actor: 'mèo', action: 'patch' });

    expect(prisma.auditEntry.count).toHaveBeenCalledWith({
      where: {
        OR: [
          { actorName: { contains: 'mèo', mode: 'insensitive' } },
          { actorDiscordId: { contains: 'mèo' } },
        ],
        action: { contains: 'patch', mode: 'insensitive' },
      },
    });
  });

  // 2026-12-20 00:00 in Vietnam (UTC+7) is 2026-12-19 17:00 UTC.
  it('lọc ngày theo lịch Việt Nam: từ đầu ngày "từ", trước đầu ngày sau "đến"', async () => {
    const { service, prisma } = make();

    await service.page(null, {
      ...QUERY,
      from: '2026-12-20',
      to: '2026-12-21',
    });

    expect(prisma.auditEntry.count).toHaveBeenCalledWith({
      where: {
        at: {
          gte: new Date('2026-12-19T17:00:00.000Z'),
          lt: new Date('2026-12-21T17:00:00.000Z'),
        },
      },
    });
  });

  it('chỉ có ngày "đến" thì không có cận dưới', async () => {
    const { service, prisma } = make();

    await service.page(null, { ...QUERY, to: '2026-12-20' });

    expect(prisma.auditEntry.count).toHaveBeenCalledWith({
      where: { at: { lt: new Date('2026-12-20T17:00:00.000Z') } },
    });
  });

  it('chỉ có ngày "từ" thì không có cận trên', async () => {
    const { service, prisma } = make();

    await service.page(null, { ...QUERY, from: '2026-12-20' });

    expect(prisma.auditEntry.count).toHaveBeenCalledWith({
      where: { at: { gte: new Date('2026-12-19T17:00:00.000Z') } },
    });
  });
});

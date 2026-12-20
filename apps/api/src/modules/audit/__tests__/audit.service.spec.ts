import { Logger } from '@nestjs/common';
import { AuditResult, AuditSource, GuildRole } from '@guild/shared/enums';
import { AUDIT_RETENTION_DAYS } from '@guild/shared/schemas';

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

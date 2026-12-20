import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import type { DiscordServerClient } from '../discord-server.client';
import { GuildsService } from '../guilds.service';

const ROWS = [
  { id: 'giang-ho', name: 'Mèo Mập Giang Hồ', discordRoleId: '111' },
  { id: 'lon-ton', name: 'Mèo Mập Lon Ton', discordRoleId: null },
];

/**
 * A service over a fake Prisma holding the two Guild rows.
 * @returns The service and the fake `findMany`
 */
function setup() {
  const findMany = jest.fn().mockResolvedValue(ROWS);
  const findFirst = jest.fn().mockResolvedValue(null);
  const $transaction = jest.fn().mockResolvedValue([]);
  const prisma = {
    guild: { findMany, findFirst },
    $transaction,
  } as unknown as PrismaService;
  const server = {
    roles: jest.fn().mockResolvedValue([{ id: '1', name: 'Giang Hồ' }]),
    channels: jest
      .fn()
      .mockResolvedValue([{ id: '2', name: 'bang-chien', category: null }]),
  } as unknown as DiscordServerClient;

  return {
    service: new GuildsService(prisma, server),
    findMany,
    findFirst,
    $transaction,
  };
}

describe('GuildsService', () => {
  it('list: mọi bang, kèm trạng thái đã nối Discord', async () => {
    const { service } = setup();

    await expect(service.list()).resolves.toEqual([
      { id: 'giang-ho', name: 'Mèo Mập Giang Hồ', isLinked: true },
      { id: 'lon-ton', name: 'Mèo Mập Lon Ton', isLinked: false },
    ]);
  });

  it('ids: id của mọi bang', async () => {
    const { service } = setup();

    await expect(service.ids()).resolves.toEqual(['giang-ho', 'lon-ton']);
  });

  it('id đọc một lần rồi giữ trong process: bảng bang không đổi khi chạy', async () => {
    const { service, findMany } = setup();

    await service.ids();
    await service.ids();

    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it('serverOptions: role và kênh của server cho dropdown', async () => {
    const { service } = setup();

    await expect(service.serverOptions()).resolves.toEqual({
      roles: [{ id: '1', name: 'Giang Hồ' }],
      channels: [{ id: '2', name: 'bang-chien', category: null }],
    });
  });

  // A member holding the role would otherwise belong to both Guilds at once.
  it('updateDiscordConfig: role đang là role của bang khác thì 409, không ghi gì', async () => {
    const { service, findFirst, $transaction } = setup();
    findFirst.mockResolvedValue(ROWS[0]);

    await expect(
      service.updateDiscordConfig('lon-ton', {
        roleId: '111',
        channels: {} as never,
      }),
    ).rejects.toThrow(
      'Role này đang là role của bang khác. Mỗi bang cần một role riêng.',
    );
    expect(findFirst).toHaveBeenCalledWith({
      where: { discordRoleId: '111', id: { not: 'lon-ton' } },
    });
    expect($transaction).not.toHaveBeenCalled();
  });
});

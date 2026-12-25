import { ConflictException } from '@nestjs/common';
import { GuildClass } from '@guild/shared/enums';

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
  const classRoleFindFirst = jest.fn().mockResolvedValue(null);
  const $transaction = jest.fn().mockResolvedValue([]);
  const classRoleFindMany = jest.fn().mockResolvedValue([]);
  const guildFindUniqueOrThrow = jest.fn();
  const botChannelCreateMany = jest.fn();
  const classChannelCreateMany = jest.fn();
  const prisma = {
    guild: {
      findMany,
      findFirst,
      update: jest.fn(),
      findUniqueOrThrow: guildFindUniqueOrThrow,
    },
    classRole: {
      findFirst: classRoleFindFirst,
      findMany: classRoleFindMany,
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    botChannel: {
      deleteMany: jest.fn(),
      createMany: botChannelCreateMany,
    },
    classChannel: {
      deleteMany: jest.fn(),
      createMany: classChannelCreateMany,
    },
    $transaction,
  } as unknown as PrismaService;
  const server = {
    roles: jest.fn().mockResolvedValue([{ id: '1', name: 'Giang Hồ' }]),
    channels: jest
      .fn()
      .mockResolvedValue([
        { id: '2', name: 'bang-chien', kind: 'text', category: null },
      ]),
  } as unknown as DiscordServerClient;

  return {
    service: new GuildsService(prisma, server),
    findMany,
    findFirst,
    classRoleFindFirst,
    classRoleFindMany,
    guildFindUniqueOrThrow,
    botChannelCreateMany,
    classChannelCreateMany,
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
      channels: [{ id: '2', name: 'bang-chien', kind: 'text', category: null }],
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
        classChannels: {} as never,
      }),
    ).rejects.toThrow(
      'Role này đang là role của bang khác. Mỗi bang cần một role riêng.',
    );
    expect(findFirst).toHaveBeenCalledWith({
      where: { discordRoleId: '111', id: { not: 'lon-ton' } },
    });
    expect($transaction).not.toHaveBeenCalled();
  });

  // Otherwise signing in with that role would also read as a class, and the other Guild's members
  // holding it would be filed into this Guild.
  it('updateDiscordConfig: role đang là role lưu phái thì 409, không ghi gì', async () => {
    const { service, classRoleFindFirst, $transaction } = setup();
    classRoleFindFirst.mockResolvedValue({ discordRoleId: '222' });

    await expect(
      service.updateDiscordConfig('lon-ton', {
        roleId: '222',
        channels: {} as never,
        classChannels: {} as never,
      }),
    ).rejects.toThrow(ConflictException);
    expect(classRoleFindFirst).toHaveBeenCalledWith({
      where: { discordRoleId: '222' },
    });
    expect($transaction).not.toHaveBeenCalled();
  });

  it('updateDiscordConfig: hai lần lưu cùng lúc, lần thua P2002 thì 409 chứ không 500', async () => {
    const { service, $transaction } = setup();
    $transaction.mockRejectedValue({ code: 'P2002' });

    await expect(
      service.updateDiscordConfig('lon-ton', {
        roleId: '333',
        channels: {} as never,
        classChannels: {} as never,
      }),
    ).rejects.toThrow(
      'Role này đang là role của bang khác. Mỗi bang cần một role riêng.',
    );
  });

  it('updateDiscordConfig: lỗi khác P2002 giữ nguyên', async () => {
    const { service, $transaction } = setup();
    $transaction.mockRejectedValue(new Error('connection lost'));

    await expect(
      service.updateDiscordConfig('lon-ton', {
        roleId: '333',
        channels: {} as never,
        classChannels: {} as never,
      }),
    ).rejects.toThrow('connection lost');
  });

  it('setClassRoles: role đang đánh dấu một bang thì 409, không ghi gì', async () => {
    const { service, findFirst, $transaction } = setup();
    findFirst.mockResolvedValue(ROWS[0]);

    await expect(
      service.setClassRoles({ CUU_LINH: '111' } as never),
    ).rejects.toThrow(
      'Role này đang là role của một bang. Role lưu phái phải khác role bang.',
    );
    expect(findFirst).toHaveBeenCalledWith({
      where: { discordRoleId: { in: ['111'] } },
    });
    expect($transaction).not.toHaveBeenCalled();
  });

  it('roleMarks: mỗi bang với role đánh dấu, theo id', async () => {
    const { service, findMany } = setup();

    await service.roleMarks();

    expect(findMany).toHaveBeenCalledWith({
      select: { id: true, discordRoleId: true },
      orderBy: { id: 'asc' },
    });
  });

  it('classOfRole: role Discord -> phái', async () => {
    const { service, classRoleFindMany } = setup();
    classRoleFindMany.mockResolvedValue([
      { discordRoleId: '444', guildClass: 'CUU_LINH' },
    ]);

    await expect(service.classOfRole()).resolves.toEqual(
      new Map([['444', 'CUU_LINH']]),
    );
  });

  it('discordConfig: role và kênh của một bang, mục đích chưa chọn là null', async () => {
    const { service, guildFindUniqueOrThrow } = setup();
    guildFindUniqueOrThrow.mockResolvedValue({
      ...ROWS[0],
      discordRoleId: '11111111111111111',
      botChannels: [{ purpose: 'BATTLE', channelId: '99999999999999999' }],
      classChannels: [{ guildClass: 'TO_VAN', channelId: '88888888888888888' }],
    });

    const config = await service.discordConfig('giang-ho');

    expect(guildFindUniqueOrThrow).toHaveBeenCalledWith({
      where: { id: 'giang-ho' },
      include: { botChannels: true, classChannels: true },
    });
    expect(config).toMatchObject({
      guildId: 'giang-ho',
      roleId: '11111111111111111',
      classChannels: { TO_VAN: '88888888888888888', CUU_LINH: null },
    });
  });

  it('updateDiscordConfig: lưu role, thay toàn bộ kênh, bỏ kênh null', async () => {
    const {
      service,
      guildFindUniqueOrThrow,
      botChannelCreateMany,
      classChannelCreateMany,
      $transaction,
    } = setup();
    guildFindUniqueOrThrow.mockResolvedValue({
      ...ROWS[1],
      botChannels: [],
      classChannels: [],
    });

    await service.updateDiscordConfig('lon-ton', {
      roleId: '333',
      channels: { BATTLE: '999', ATTENDANCE: null } as never,
      classChannels: { CUU_LINH: '888', TO_VAN: null } as never,
    });

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(botChannelCreateMany).toHaveBeenCalledWith({
      data: [{ guildId: 'lon-ton', purpose: 'BATTLE', channelId: '999' }],
    });
    expect(classChannelCreateMany).toHaveBeenCalledWith({
      data: [{ guildId: 'lon-ton', guildClass: 'CUU_LINH', channelId: '888' }],
    });
  });

  it('updateDiscordConfig: roleId null gỡ liên kết mà không kiểm trùng role', async () => {
    const { service, findFirst, guildFindUniqueOrThrow } = setup();
    guildFindUniqueOrThrow.mockResolvedValue({
      ...ROWS[1],
      botChannels: [],
      classChannels: [],
    });

    await service.updateDiscordConfig('lon-ton', {
      roleId: null,
      channels: {} as never,
      classChannels: {} as never,
    });

    expect(findFirst).not.toHaveBeenCalled();
  });

  it('classRoles: đủ mọi phái, phái chưa chọn là null', async () => {
    const { service } = setup();

    const roles = await service.classRoles();

    expect(Object.keys(roles).sort()).toEqual(Object.values(GuildClass).sort());
    expect(Object.values(roles).every((id) => id === null)).toBe(true);
  });

  it('ids: đọc lỗi thì không nhớ, lần sau thử lại', async () => {
    const { service, findMany } = setup();
    findMany.mockRejectedValueOnce(new Error('db down'));

    await expect(service.ids()).rejects.toThrow('db down');
    await expect(service.ids()).resolves.toEqual(['giang-ho', 'lon-ton']);
  });

  it('setClassRoles: role không trùng role bang nào thì lưu', async () => {
    const { service, $transaction } = setup();

    await service.setClassRoles({ CUU_LINH: '444' } as never);

    expect($transaction).toHaveBeenCalledTimes(1);
  });
});

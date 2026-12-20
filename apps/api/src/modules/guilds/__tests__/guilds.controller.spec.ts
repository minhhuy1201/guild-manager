import { AUDIT_FEDERATION_METADATA } from '../../../common';
import { accessOf, guardsOf } from '../../../__tests__/guards-of';
import { CapabilityGuard, JwtAuthGuard } from '../../../common';
import { GuildsController } from '../guilds.controller';

describe('GuildsController', () => {
  it('khoá cả controller cho Đương Gia, bước qua JWT rồi Capability', () => {
    expect(guardsOf(GuildsController)).toEqual([JwtAuthGuard, CapabilityGuard]);
    expect(accessOf(GuildsController)).toEqual({ kind: 'guildLeader' });
  });

  it.each(['classRoles', 'setClassRoles'])(
    'route %s chỉ Admin: role phái là một cài đặt chung của liên đoàn',
    (method) => {
      expect(accessOf(GuildsController, method)).toEqual({ kind: 'admin' });
    },
  );

  it('lưu role phái là hành động cấp liên đoàn, dòng nhật ký không mang bang', () => {
    const handler = Object.getOwnPropertyDescriptor(
      GuildsController.prototype,
      'setClassRoles',
    )?.value as object;

    expect(Reflect.getMetadata(AUDIT_FEDERATION_METADATA, handler)).toBe(true);
  });

  it('đọc và lưu cấu hình Discord luôn theo bang đang hoạt động', async () => {
    const service = {
      discordConfig: jest.fn().mockResolvedValue({ guildId: 'giang-ho' }),
      updateDiscordConfig: jest.fn().mockResolvedValue({ guildId: 'giang-ho' }),
    };
    const controller = new GuildsController(service as never);
    const body = { roleId: '1', channels: {} } as never;

    await controller.discordConfig('giang-ho');
    await controller.updateDiscordConfig('giang-ho', body);

    expect(service.discordConfig).toHaveBeenCalledWith('giang-ho');
    expect(service.updateDiscordConfig).toHaveBeenCalledWith('giang-ho', body);
  });

  it('danh sách server và role phái đi thẳng xuống service', async () => {
    const service = {
      serverOptions: jest.fn().mockResolvedValue({ roles: [], channels: [] }),
      classRoles: jest.fn().mockResolvedValue({}),
      setClassRoles: jest.fn().mockResolvedValue({}),
    };
    const controller = new GuildsController(service as never);
    const body = { CUU_LINH: '1' } as never;

    await controller.serverOptions();
    await controller.classRoles();
    await controller.setClassRoles(body);

    expect(service.serverOptions).toHaveBeenCalledTimes(1);
    expect(service.classRoles).toHaveBeenCalledTimes(1);
    expect(service.setClassRoles).toHaveBeenCalledWith(body);
  });
});

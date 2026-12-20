import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { GuildRole } from '@guild/shared/enums';

import { DEFAULT_GUILD_ID, resolveActiveGuild } from '../active-guild';

const GUILDS = ['giang-ho', 'lon-ton'] as const;

describe('resolveActiveGuild - bang đang chọn của một request', () => {
  it('ADMIN gửi header là bang có thật thì dùng bang đó', () => {
    const actor = { role: GuildRole.ADMIN, homeGuildId: 'giang-ho' };

    expect(resolveActiveGuild(actor, 'lon-ton', GUILDS)).toBe('lon-ton');
  });

  it('ADMIN không gửi header thì ở bang của mình', () => {
    const actor = { role: GuildRole.ADMIN, homeGuildId: 'lon-ton' };

    expect(resolveActiveGuild(actor, undefined, GUILDS)).toBe('lon-ton');
  });

  it('ADMIN gửi header rỗng thì coi như không gửi', () => {
    const actor = { role: GuildRole.ADMIN, homeGuildId: 'lon-ton' };

    expect(resolveActiveGuild(actor, '', GUILDS)).toBe('lon-ton');
  });

  it('ADMIN gửi header không phải bang có thật thì bị từ chối 400', () => {
    const actor = { role: GuildRole.ADMIN, homeGuildId: 'giang-ho' };

    expect(() => resolveActiveGuild(actor, 'bang-la', GUILDS)).toThrow(
      BadRequestException,
    );
  });

  it('rescue admin (không có bang) không gửi header thì ở giang-ho', () => {
    const actor = { role: GuildRole.ADMIN, homeGuildId: null };

    expect(DEFAULT_GUILD_ID).toBe('giang-ho');
    expect(resolveActiveGuild(actor, undefined, GUILDS)).toBe(DEFAULT_GUILD_ID);
  });

  it('rescue admin vẫn chọn được bang qua header', () => {
    const actor = { role: GuildRole.ADMIN, homeGuildId: null };

    expect(resolveActiveGuild(actor, 'lon-ton', GUILDS)).toBe('lon-ton');
  });

  it.each([GuildRole.GUILD_LEADER, GuildRole.MANAGER, GuildRole.MEMBER])(
    '%s gửi header bang khác thì header bị bỏ qua, vẫn ở bang của mình',
    (role) => {
      const actor = { role, homeGuildId: 'giang-ho' };

      expect(resolveActiveGuild(actor, 'lon-ton', GUILDS)).toBe('giang-ho');
    },
  );

  it('role khác gửi header lạ cũng chỉ bị bỏ qua, không lỗi', () => {
    const actor = { role: GuildRole.MEMBER, homeGuildId: 'lon-ton' };

    expect(resolveActiveGuild(actor, 'bang-la', GUILDS)).toBe('lon-ton');
  });

  it('người không còn hàng thành viên (không phải ADMIN) không có bang nào: 403', () => {
    const actor = { role: GuildRole.MEMBER, homeGuildId: null };

    expect(() => resolveActiveGuild(actor, 'giang-ho', GUILDS)).toThrow(
      ForbiddenException,
    );
  });
});

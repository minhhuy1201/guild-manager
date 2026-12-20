import {
  Capability,
  GrantableCommand,
  GuildClass,
  GuildRole,
} from '@guild/shared/enums';

import { TOKEN_TYPE } from '../../../common';
import type { GuildMemberRow } from '../../characters/characters.public';
import { ActorLookupService } from '../../auth/auth.public';
import { ActorResolver } from '../actor-resolver';

/** A Character row as `findByDiscordId` now returns it. */
const ROW: GuildMemberRow = {
  id: 'meo-beo-k7ma3x',
  name: 'Mèo Béo',
  guildClass: GuildClass.CUU_LINH,
  guildId: 'giang-ho',
  discordId: '111',
  discordUsername: 'meobeo',
  discordAvatar: null,
  lastLoginAt: null,
  role: GuildRole.MEMBER,
  capabilities: [],
  grantedCommands: [],
};

/**
 * Build a resolver over stubbed collaborators.
 * @param options.member - What CharactersService.findByDiscordId returns
 * @param options.adminIds - Raw DISCORD_ADMIN_IDS value
 * @returns The resolver under test
 */
function makeResolver(options: {
  member: GuildMemberRow | null;
  adminIds: string;
}): ActorResolver {
  const characters = {
    findByDiscordId: jest.fn().mockResolvedValue(options.member),
  };
  const config = { get: jest.fn().mockReturnValue(options.adminIds) };

  const guilds = { ids: jest.fn().mockResolvedValue(['giang-ho', 'lon-ton']) };

  return new ActorResolver(
    new ActorLookupService(characters as never, config as never),
    guilds as never,
  );
}

describe('ActorResolver', () => {
  it('dựng actor từ nhân vật đã được gán', async () => {
    const resolver = makeResolver({ member: ROW, adminIds: '' });

    // The whole row, not just the id: every caller needed the name and the Discord ID too, and was
    // reading the same row again to get them.
    await expect(resolver.resolve('111')).resolves.toEqual({
      actor: {
        sub: '111',
        role: GuildRole.MEMBER,
        type: TOKEN_TYPE.access,
        capabilities: [],
        grantedCommands: [],
      },
      character: ROW,
      guildId: 'giang-ho',
    });
  });

  it('danh sách cứu hộ thắng role trong database', async () => {
    const resolver = makeResolver({ member: ROW, adminIds: '111' });

    const resolved = await resolver.resolve('111');

    expect(resolved?.actor.role).toBe(GuildRole.ADMIN);
  });

  it('admin cứu hộ không có nhân vật vẫn dùng bot được', async () => {
    const resolver = makeResolver({ member: null, adminIds: '111' });

    await expect(resolver.resolve('111')).resolves.toEqual({
      actor: {
        sub: '111',
        role: GuildRole.ADMIN,
        type: TOKEN_TYPE.access,
        capabilities: [],
        grantedCommands: [],
      },
      character: null,
      guildId: 'giang-ho',
    });
  });

  it('trả null khi không có nhân vật và cũng không cứu hộ', async () => {
    // Nobody has assigned this person a discordId yet - the bot has to say exactly that, not go
    // quiet.
    const resolver = makeResolver({ member: null, adminIds: '999' });

    await expect(resolver.resolve('111')).resolves.toBeNull();
  });

  it('Quản lý mang Grant của hàng mình, đọc từ cùng lần đọc nhân vật', async () => {
    const manager = {
      ...ROW,
      role: GuildRole.MANAGER,
      capabilities: [Capability.ATTENDANCE],
      grantedCommands: [GrantableCommand.THONG_BAO],
    };
    const resolver = makeResolver({ member: manager, adminIds: '' });

    await expect(resolver.resolve('111')).resolves.toEqual({
      actor: {
        sub: '111',
        role: GuildRole.MANAGER,
        type: TOKEN_TYPE.access,
        capabilities: [Capability.ATTENDANCE],
        grantedCommands: [GrantableCommand.THONG_BAO],
      },
      character: manager,
      guildId: 'giang-ho',
    });
  });

  it('Quản lý chưa được tick gì thì mang hai mảng rỗng', async () => {
    const resolver = makeResolver({
      member: { ...ROW, role: GuildRole.MANAGER },
      adminIds: '',
    });

    const resolved = await resolver.resolve('111');

    expect(resolved?.actor.capabilities).toEqual([]);
    expect(resolved?.actor.grantedCommands).toEqual([]);
  });

  it('Admin cứu hộ có hàng Quản lý vẫn là Admin, không mang Grant', async () => {
    const resolver = makeResolver({
      member: {
        ...ROW,
        role: GuildRole.MANAGER,
        capabilities: [Capability.ATTENDANCE],
      },
      adminIds: '111',
    });

    const resolved = await resolver.resolve('111');

    expect(resolved?.actor.role).toBe(GuildRole.ADMIN);
    expect(resolved?.actor.capabilities).toEqual([]);
    expect(resolved?.actor.grantedCommands).toEqual([]);
  });
});

describe('ActorResolver - bang', () => {
  it('thành viên hành động trong bang của mình', async () => {
    const resolver = makeResolver({
      member: { ...ROW, guildId: 'lon-ton' },
      adminIds: '',
    });

    const resolved = await resolver.resolve('111');

    expect(resolved?.guildId).toBe('lon-ton');
  });

  it('option bang không có tác dụng với người không phải Admin', async () => {
    const resolver = makeResolver({
      member: { ...ROW, guildId: 'lon-ton' },
      adminIds: '',
    });

    const resolved = await resolver.resolve('111', 'giang-ho');

    expect(resolved?.guildId).toBe('lon-ton');
  });

  it('Quản lý cũng không đổi được bang bằng option', async () => {
    const resolver = makeResolver({
      member: { ...ROW, role: GuildRole.MANAGER, guildId: 'lon-ton' },
      adminIds: '',
    });

    const resolved = await resolver.resolve('111', 'giang-ho');

    expect(resolved?.guildId).toBe('lon-ton');
  });

  it('Admin không chọn bang thì ở bang của mình', async () => {
    const resolver = makeResolver({
      member: { ...ROW, role: GuildRole.ADMIN, guildId: 'lon-ton' },
      adminIds: '',
    });

    const resolved = await resolver.resolve('111');

    expect(resolved?.guildId).toBe('lon-ton');
  });

  it('Admin chọn bang khác thì hành động ở bang đó', async () => {
    const resolver = makeResolver({
      member: { ...ROW, role: GuildRole.ADMIN, guildId: 'giang-ho' },
      adminIds: '',
    });

    const resolved = await resolver.resolve('111', 'lon-ton');

    expect(resolved?.guildId).toBe('lon-ton');
  });

  it('Admin chọn bang không tồn tại thì bị từ chối', async () => {
    const resolver = makeResolver({
      member: { ...ROW, role: GuildRole.ADMIN },
      adminIds: '',
    });

    await expect(resolver.resolve('111', 'khong-co')).rejects.toThrow(
      'Bang được chọn không tồn tại.',
    );
  });

  it('admin cứu hộ không có nhân vật hành động trong bang mặc định', async () => {
    const resolver = makeResolver({ member: null, adminIds: '111' });

    const resolved = await resolver.resolve('111');

    expect(resolved?.guildId).toBe('giang-ho');
  });
});

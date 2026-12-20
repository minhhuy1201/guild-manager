import { Logger, UnauthorizedException } from '@nestjs/common';
import {
  Capability,
  GrantableCommand,
  GuildClass,
  GuildRole,
} from '@guild/shared/enums';

import { ActorLookupService } from '../actor-lookup.service';
import { AuthService } from '../auth.service';
import { AUTH_ERROR } from '../auth.constant';

/** A Discord ID on the rescue list of the fake config below. */
const RESCUE_ID = '999888777666555444';

/** Fake env config for the service. */
const config = {
  get: (key: string) =>
    ({
      WEB_ORIGIN: 'http://localhost:3000',
      DISCORD_CLIENT_ID: 'app-id',
      DISCORD_CLIENT_SECRET: 'app-secret',
      DISCORD_REDIRECT_URI: 'http://localhost:3001/api/auth/discord/callback',
      DISCORD_ADMIN_IDS: RESCUE_ID,
      DISCORD_GUILD_ID: '555444333222111000',
    })[key],
} as never;

/** The Discord roles of the fake Federation server. */
const GIANG_HO_ROLE = 'role-giang-ho';
const LON_TON_ROLE = 'role-lon-ton';
const KIEM_ROLE = 'role-kiem';

const now = new Date('2026-08-24T10:00:00.000Z');
const clock = { now: () => now } as never;

/** A Character row sufficient to build a SessionUser, as `findByDiscordId` returns it. */
const ROW = {
  id: 'meo-beo-k7ma3x',
  name: 'Mèo Béo',
  guildClass: GuildClass.THIET_Y,
  guildId: 'giang-ho',
  discordUsername: 'meobeo',
  role: GuildRole.MEMBER,
  capabilities: [] as Capability[],
  grantedCommands: [] as GrantableCommand[],
};

/**
 * Fake the two fetch calls in `exchangeCodeForProfile`: the code exchange, then the profile read.
 * @param profile - Discord profile the second call returns
 * @returns The global.fetch mock
 */
function mockDiscord(
  profile: {
    id: string;
    username: string;
    avatar?: string | null;
  },
  member?: { roles: string[]; nick?: string } | null,
) {
  const fetchMock = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: 't' }), { status: 200 }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify(profile), { status: 200 }),
    );

  // `undefined` queues no third call: a rescue admin's member is never read. `null` is a 404, the
  // answer for someone who is not in the server.
  if (member === null) {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 404 }));
  } else if (member) {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(member), { status: 200 }),
    );
  }

  return fetchMock;
}

/**
 * Build AuthService with fake dependencies.
 * @param overrides - Fake Prisma, CharactersService and JwtService per test case
 * @returns The ready service plus the mocks, to inspect the calls
 */
function makeService(overrides: {
  characters?: Record<string, jest.Mock>;
  authExchange?: Record<string, jest.Mock>;
  pendingRegistration?: Record<string, jest.Mock>;
  guilds?: Record<string, jest.Mock>;
  jwt?: Record<string, jest.Mock>;
}) {
  const jwt = {
    signAsync: jest.fn().mockResolvedValue('signed-token'),
    verifyAsync: jest.fn(),
    ...overrides.jwt,
  };
  const prisma = {
    authExchange: {
      create: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUnique: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      ...overrides.authExchange,
    },
    pendingRegistration: {
      create: jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      findFirst: jest.fn().mockResolvedValue(null),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest.fn(),
      ...overrides.pendingRegistration,
    },
  };
  const characters = {
    findByDiscordId: jest.fn().mockResolvedValue(null),
    touchLogin: jest.fn().mockResolvedValue(undefined),
    findById: jest.fn().mockResolvedValue(null),
    moveToGuild: jest.fn().mockResolvedValue(undefined),
    register: jest.fn().mockResolvedValue(undefined),
    ...overrides.characters,
  };
  const guilds = {
    list: jest.fn().mockResolvedValue([GIANG_HO, LON_TON]),
    roleMarks: jest.fn().mockResolvedValue([
      { id: 'giang-ho', discordRoleId: GIANG_HO_ROLE },
      { id: 'lon-ton', discordRoleId: LON_TON_ROLE },
    ]),
    classOfRole: jest
      .fn()
      .mockResolvedValue(new Map([[KIEM_ROLE, GuildClass.CUU_LINH]])),
    ...overrides.guilds,
  };

  return {
    service: new AuthService(
      config,
      jwt as never,
      prisma as never,
      characters as never,
      new ActorLookupService(characters as never, config),
      guilds as never,
      clock,
    ),
    jwt,
    prisma,
    characters,
    guilds,
  };
}

/** The two Guilds as `GuildsService.list` returns them. */
const GIANG_HO = { id: 'giang-ho', name: 'Mèo Mập Giang Hồ', isLinked: false };
const LON_TON = { id: 'lon-ton', name: 'Mèo Mập Lon Ton', isLinked: false };

afterEach(() => jest.restoreAllMocks());

describe('AuthService.authorizeUrl', () => {
  it('ký state mang theo đường dẫn quay lại đã lọc', async () => {
    const { service, jwt } = makeService({});

    const url = await service.authorizeUrl('//evil.example');

    expect(new URL(url).searchParams.get('state')).toBe('signed-token');
    const [statePayload] = jwt.signAsync.mock.calls[0] as [
      Record<string, unknown>,
    ];
    expect(statePayload).toMatchObject({
      type: 'oauth_state',
      redirect: '/',
    });
  });
});

describe('AuthService.handleCallback', () => {
  /** A valid state that `readState` will accept. */
  const validState = { sub: 'nonce', type: 'oauth_state', redirect: '/' };

  it('đá về trang đăng nhập khi không có role bang nào', async () => {
    const { service, jwt, prisma } = makeService({});
    jwt.verifyAsync.mockResolvedValue(validState);
    mockDiscord({ id: '111', username: 'nguoila' }, { roles: [] });

    const url = await service.handleCallback({ code: 'c', state: 's' });

    expect(url).toContain(`error=${AUTH_ERROR.notMember}`);
    expect(prisma.authExchange.create).not.toHaveBeenCalled();
    expect(prisma.pendingRegistration.create).not.toHaveBeenCalled();
  });

  it('đá về trang đăng nhập khi có role của cả hai bang, kể cả thành viên đã có', async () => {
    const { service, jwt, characters } = makeService({
      characters: { findByDiscordId: jest.fn().mockResolvedValue(ROW) },
    });
    jwt.verifyAsync.mockResolvedValue(validState);
    mockDiscord(
      { id: '123456789012345678', username: 'meobeo' },
      { roles: [GIANG_HO_ROLE, LON_TON_ROLE] },
    );

    const url = await service.handleCallback({ code: 'c', state: 's' });

    expect(url).toContain(`error=${AUTH_ERROR.duplicateGuildRole}`);
    expect(characters.touchLogin).not.toHaveBeenCalled();
  });

  it('đá về trang đăng nhập khi tài khoản chưa vào server', async () => {
    const { service, jwt } = makeService({});
    jwt.verifyAsync.mockResolvedValue(validState);
    mockDiscord({ id: '111', username: 'nguoila' }, null);

    const url = await service.handleCallback({ code: 'c', state: 's' });

    expect(url).toContain(`error=${AUTH_ERROR.notInServer}`);
  });

  it('Discord lỗi khi đọc thành viên server không bị đọc thành "chưa vào server"', async () => {
    const { service, jwt } = makeService({});
    jwt.verifyAsync.mockResolvedValue(validState);
    mockDiscord({ id: '111', username: 'nguoila' }).mockResolvedValueOnce(
      new Response('{}', { status: 500 }),
    );

    const url = await service.handleCallback({ code: 'c', state: 's' });

    expect(url).toContain(`error=${AUTH_ERROR.upstream}`);
  });

  it('Admin cứu hộ vào được mà không đọc thành viên server', async () => {
    const { service, jwt } = makeService({});
    jwt.verifyAsync.mockResolvedValue(validState);
    const fetchMock = mockDiscord({ id: RESCUE_ID, username: 'cuuho' });

    const url = new URL(
      await service.handleCallback({ code: 'c', state: 's' }),
    );

    expect(url.pathname).toBe('/dang-nhap/discord');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('người mới được đăng ký chờ 15 phút, điền sẵn nickname và phái, chưa tạo thành viên', async () => {
    const { service, jwt, prisma, characters } = makeService({});
    jwt.verifyAsync.mockResolvedValue({ ...validState, redirect: '/pov' });
    mockDiscord(
      { id: '111', username: 'nguoila', avatar: null },
      { roles: [LON_TON_ROLE, KIEM_ROLE], nick: 'Mèo Béo' },
    );

    const url = new URL(
      await service.handleCallback({ code: 'c', state: 's' }),
    );

    expect(url.pathname).toBe('/dang-nhap/hoan-tat');
    expect(url.searchParams.get('redirect')).toBe('/pov');
    const token = url.searchParams.get('token');
    expect(token).toBeTruthy();
    expect(prisma.pendingRegistration.create).toHaveBeenCalledWith({
      data: {
        id: token,
        discordId: '111',
        guildId: 'lon-ton',
        discordUsername: 'nguoila',
        discordAvatar: null,
        suggestedName: 'Mèo Béo',
        suggestedClass: GuildClass.CUU_LINH,
        expiresAt: new Date(now.getTime() + 15 * 60_000),
      },
    });
    expect(characters.register).not.toHaveBeenCalled();
    expect(prisma.authExchange.create).not.toHaveBeenCalled();
  });

  it('đăng ký mới thay thế đăng ký cũ của cùng Discord ID và quét dòng hết hạn', async () => {
    const { service, jwt, prisma } = makeService({});
    jwt.verifyAsync.mockResolvedValue(validState);
    mockDiscord({ id: '111', username: 'nguoila' }, { roles: [GIANG_HO_ROLE] });

    await service.handleCallback({ code: 'c', state: 's' });

    expect(prisma.pendingRegistration.deleteMany).toHaveBeenCalledWith({
      where: { OR: [{ expiresAt: { lt: now } }, { discordId: '111' }] },
    });
  });

  it('chuyển bang khi role bang đổi, rồi ghi đăng nhập và đồng bộ phái', async () => {
    const { service, jwt, characters } = makeService({
      characters: { findByDiscordId: jest.fn().mockResolvedValue(ROW) },
    });
    jwt.verifyAsync.mockResolvedValue(validState);
    mockDiscord(
      { id: '123456789012345678', username: 'meobeo', avatar: null },
      { roles: [LON_TON_ROLE, KIEM_ROLE] },
    );

    const url = new URL(
      await service.handleCallback({ code: 'c', state: 's' }),
    );

    expect(url.pathname).toBe('/dang-nhap/discord');
    expect(characters.moveToGuild).toHaveBeenCalledWith(
      ROW.id,
      'lon-ton',
      'SIGN_IN',
    );
    expect(characters.touchLogin).toHaveBeenCalledWith(
      ROW.id,
      'meobeo',
      null,
      now,
      GuildClass.CUU_LINH,
    );
  });

  it('ghi đăng nhập lỗi thì vẫn trả URL báo lỗi, không ném', async () => {
    const { service, jwt, characters } = makeService({
      characters: {
        findByDiscordId: jest.fn().mockResolvedValue(ROW),
        moveToGuild: jest.fn().mockRejectedValue(new Error('db down')),
      },
    });
    jwt.verifyAsync.mockResolvedValue(validState);
    mockDiscord(
      { id: '123456789012345678', username: 'meobeo', avatar: null },
      { roles: [LON_TON_ROLE, KIEM_ROLE] },
    );
    jest.spyOn(Logger.prototype, 'error').mockImplementation();

    const url = await service.handleCallback({ code: 'c', state: 's' });

    expect(url).toContain(`error=${AUTH_ERROR.upstream}`);
    expect(characters.touchLogin).not.toHaveBeenCalled();
  });

  it('không chuyển bang khi role bang khớp bang hiện tại', async () => {
    const { service, jwt, characters } = makeService({
      characters: { findByDiscordId: jest.fn().mockResolvedValue(ROW) },
    });
    jwt.verifyAsync.mockResolvedValue(validState);
    mockDiscord(
      { id: '123456789012345678', username: 'meobeo' },
      { roles: [GIANG_HO_ROLE] },
    );

    await service.handleCallback({ code: 'c', state: 's' });

    expect(characters.moveToGuild).not.toHaveBeenCalled();
  });

  it('thành viên của bang chưa nối Discord vẫn đăng nhập được khi không có role bang', async () => {
    const { service, jwt, characters } = makeService({
      characters: { findByDiscordId: jest.fn().mockResolvedValue(ROW) },
      guilds: {
        roleMarks: jest.fn().mockResolvedValue([
          { id: 'giang-ho', discordRoleId: null },
          { id: 'lon-ton', discordRoleId: LON_TON_ROLE },
        ]),
      },
    });
    jwt.verifyAsync.mockResolvedValue(validState);
    mockDiscord(
      { id: '123456789012345678', username: 'meobeo' },
      { roles: [] },
    );

    const url = new URL(
      await service.handleCallback({ code: 'c', state: 's' }),
    );

    expect(url.pathname).toBe('/dang-nhap/discord');
    expect(characters.moveToGuild).not.toHaveBeenCalled();
  });

  it('ADMIN không bị role bang chặn', async () => {
    const { service, jwt, characters } = makeService({
      characters: {
        findByDiscordId: jest
          .fn()
          .mockResolvedValue({ ...ROW, role: GuildRole.ADMIN }),
      },
    });
    jwt.verifyAsync.mockResolvedValue(validState);
    mockDiscord(
      { id: '123456789012345678', username: 'meobeo' },
      { roles: [GIANG_HO_ROLE, LON_TON_ROLE] },
    );

    const url = new URL(
      await service.handleCallback({ code: 'c', state: 's' }),
    );

    expect(url.pathname).toBe('/dang-nhap/discord');
    expect(characters.moveToGuild).not.toHaveBeenCalled();
  });

  it('đá về trang đăng nhập khi người dùng bấm Huỷ', async () => {
    const { service } = makeService({});

    const url = await service.handleCallback({ error: 'access_denied' });

    expect(url).toContain(`error=${AUTH_ERROR.denied}`);
  });

  it('callback thiếu code hoặc state là phiên hết hạn, không phải huỷ', async () => {
    // One line covering the three cases that used to tell anyone following a stale authorize link
    // that they had pressed Cancel.
    const { service } = makeService({});

    await expect(service.handleCallback({ state: 's' })).resolves.toContain(
      `error=${AUTH_ERROR.expired}`,
    );
    await expect(service.handleCallback({ code: 'c' })).resolves.toContain(
      `error=${AUTH_ERROR.expired}`,
    );
  });

  it('đá về trang đăng nhập khi state hỏng', async () => {
    const { service, jwt } = makeService({});
    jwt.verifyAsync.mockRejectedValue(new Error('bad signature'));

    const url = await service.handleCallback({ code: 'c', state: 'hong' });

    expect(url).toContain(`error=${AUTH_ERROR.expired}`);
  });

  it('đá về trang đăng nhập khi không gọi được Discord', async () => {
    const { service, jwt } = makeService({});
    jwt.verifyAsync.mockResolvedValue(validState);
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('ECONNRESET'));

    const url = await service.handleCallback({ code: 'c', state: 's' });

    expect(url).toContain(`error=${AUTH_ERROR.upstream}`);
  });

  it('phát mã đổi và ghi lần đăng nhập khi Discord ID khớp thành viên', async () => {
    const { service, jwt, prisma, characters } = makeService({
      characters: {
        findByDiscordId: jest.fn().mockResolvedValue(ROW),
      },
    });
    jwt.verifyAsync.mockResolvedValue({
      ...validState,
      redirect: '/lich-su-diem-danh',
    });
    mockDiscord(
      {
        id: '123456789012345678',
        username: 'meobeo',
        avatar: 'a1b2c3d4e5f6',
      },
      { roles: [GIANG_HO_ROLE] },
    );

    const url = new URL(
      await service.handleCallback({ code: 'c', state: 's' }),
    );

    expect(url.pathname).toBe('/dang-nhap/discord');
    expect(url.searchParams.get('redirect')).toBe('/lich-su-diem-danh');
    expect(url.searchParams.get('exchange')).toBeTruthy();
    expect(characters.touchLogin).toHaveBeenCalledWith(
      ROW.id,
      'meobeo',
      'a1b2c3d4e5f6',
      now,
      null,
    );
    expect(prisma.authExchange.create).toHaveBeenCalledTimes(1);
  });
});

describe('AuthService registration', () => {
  const PENDING = {
    id: 'tok',
    discordId: '111',
    guildId: 'lon-ton',
    discordUsername: 'nguoila',
    discordAvatar: null,
    suggestedName: 'Mèo Béo',
    suggestedClass: GuildClass.CUU_LINH,
  };

  it('trang hoàn tất hồ sơ đọc được bang và giá trị điền sẵn mà không tiêu thụ mã', async () => {
    const { service, prisma } = makeService({
      pendingRegistration: {
        findFirst: jest.fn().mockResolvedValue(PENDING),
      },
    });

    await expect(service.pendingRegistration('tok')).resolves.toEqual({
      guild: LON_TON,
      suggestedName: 'Mèo Béo',
      suggestedClass: GuildClass.CUU_LINH,
    });
    expect(prisma.pendingRegistration.findFirst).toHaveBeenCalledWith({
      where: { id: 'tok', usedAt: null, expiresAt: { gt: now } },
    });
    expect(prisma.pendingRegistration.updateMany).not.toHaveBeenCalled();
  });

  it('mã không có, đã dùng hay hết hạn thì 401', async () => {
    const { service } = makeService({});

    await expect(service.pendingRegistration('tok')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('gửi hồ sơ: tiêu thụ mã một lần, tạo thành viên bằng tên đã xác nhận rồi phát token', async () => {
    const created = { ...ROW, guildId: 'lon-ton', discordId: '111' };
    const { service, prisma, characters } = makeService({
      pendingRegistration: {
        findUniqueOrThrow: jest.fn().mockResolvedValue(PENDING),
      },
    });
    // After `register` the member exists, which is what `issueTokens` reads.
    characters.register.mockImplementation(() => {
      characters.findByDiscordId.mockResolvedValue(created);

      return Promise.resolve();
    });

    const tokens = await service.completeRegistration({
      token: 'tok',
      name: 'Tên Ingame',
      guildClass: GuildClass.THIET_Y,
    });

    expect(prisma.pendingRegistration.updateMany).toHaveBeenCalledWith({
      where: { id: 'tok', usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    expect(characters.register).toHaveBeenCalledWith({
      guildId: 'lon-ton',
      name: 'Tên Ingame',
      guildClass: GuildClass.THIET_Y,
      discordId: '111',
      discordUsername: 'nguoila',
      discordAvatar: null,
    });
    expect(tokens.accessToken).toBe('signed-token');
    expect(tokens.user.activeGuild).toEqual(LON_TON);
  });

  it('mã đã dùng thì 401 và không tạo thành viên', async () => {
    const { service, characters } = makeService({
      pendingRegistration: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    });

    await expect(
      service.completeRegistration({
        token: 'tok',
        name: 'Tên',
        guildClass: GuildClass.THIET_Y,
      }),
    ).rejects.toThrow(UnauthorizedException);
    expect(characters.register).not.toHaveBeenCalled();
  });
});

describe('AuthService.exchange', () => {
  it('từ chối mã đã dùng', async () => {
    const { service } = makeService({
      authExchange: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    });

    await expect(service.exchange({ code: 'da-dung' })).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('ép vai ADMIN cho Discord ID trong danh sách cứu hộ', async () => {
    const { service, prisma, characters } = makeService({
      characters: {
        findByDiscordId: jest.fn().mockResolvedValue(ROW),
      },
      authExchange: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'ma',
          discordId: RESCUE_ID,
        }),
      },
    });

    const tokens = await service.exchange({ code: 'ma' });

    expect(tokens.user.role).toBe(GuildRole.ADMIN);
    expect(tokens.user.character).toEqual({
      id: ROW.id,
      name: ROW.name,
      guildClass: ROW.guildClass,
    });
    expect(characters.findByDiscordId).toHaveBeenCalledWith(RESCUE_ID);
    expect(prisma.authExchange.deleteMany).toHaveBeenCalled();
  });

  it('chỉ đọc bảng Character đúng một lần cho mỗi phiên', async () => {
    // A login used to read the same row twice: once by discordId, once by id.
    const { service, characters } = makeService({
      characters: { findByDiscordId: jest.fn().mockResolvedValue(ROW) },
      authExchange: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: 'ma', discordId: '123456789012345678' }),
      },
    });

    await service.exchange({ code: 'ma' });

    expect(characters.findByDiscordId).toHaveBeenCalledTimes(1);
    expect(characters.findById).not.toHaveBeenCalled();
  });
});

describe('AuthService.refresh', () => {
  it('chấm dứt phiên khi Discord ID không còn gắn nhân vật nào', async () => {
    const { service, jwt } = makeService({});
    jwt.verifyAsync.mockResolvedValue({
      sub: '111',
      role: GuildRole.MEMBER,
      type: 'refresh',
    });

    await expect(service.refresh({ refreshToken: 'r' })).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('phát cặp token mới với vai đọc lại từ database', async () => {
    const { service, jwt } = makeService({
      characters: {
        findByDiscordId: jest
          .fn()
          .mockResolvedValue({ ...ROW, role: GuildRole.ADMIN }),
      },
    });
    jwt.verifyAsync.mockResolvedValue({
      sub: '123456789012345678',
      role: GuildRole.MEMBER,
      type: 'refresh',
    });

    const tokens = await service.refresh({ refreshToken: 'r' });

    expect(tokens.user.role).toBe(GuildRole.ADMIN);
  });
});

describe('AuthService.me', () => {
  const PAYLOAD = {
    sub: '123456789012345678',
    role: GuildRole.MANAGER,
    type: 'access',
  } as const;

  it('trả Grant của Manager để web lọc nav và route', async () => {
    const { service } = makeService({
      characters: {
        findByDiscordId: jest.fn().mockResolvedValue({
          ...ROW,
          role: GuildRole.MANAGER,
          capabilities: [Capability.SCHEDULE],
          grantedCommands: [GrantableCommand.THONG_BAO],
        }),
      },
    });

    const me = await service.me(PAYLOAD, 'giang-ho');

    expect(me).toMatchObject({
      role: GuildRole.MANAGER,
      capabilities: [Capability.SCHEDULE],
      grantedCommands: [GrantableCommand.THONG_BAO],
    });
  });

  it('Member và Admin nhận hai mảng rỗng', async () => {
    for (const role of [GuildRole.MEMBER, GuildRole.ADMIN]) {
      const { service } = makeService({
        characters: {
          findByDiscordId: jest.fn().mockResolvedValue({ ...ROW, role }),
        },
      });

      const me = await service.me({ ...PAYLOAD, role }, 'giang-ho');

      expect(me).toMatchObject({ capabilities: [], grantedCommands: [] });
    }
  });

  it('Admin cứu hộ có hàng Quản lý vẫn là Admin, không mang Grant', async () => {
    const { service } = makeService({
      characters: {
        findByDiscordId: jest.fn().mockResolvedValue({
          ...ROW,
          role: GuildRole.MANAGER,
          capabilities: [Capability.SCHEDULE],
        }),
      },
    });

    const me = await service.me({ ...PAYLOAD, sub: RESCUE_ID }, 'giang-ho');

    expect(me).toMatchObject({ role: GuildRole.ADMIN, capabilities: [] });
  });

  it('trả bang của người dùng và bang đang chọn; role khác ADMIN không có danh sách bang', async () => {
    const { service } = makeService({
      characters: {
        findByDiscordId: jest
          .fn()
          .mockResolvedValue({ ...ROW, guildId: 'lon-ton' }),
      },
    });

    const me = await service.me(
      { ...PAYLOAD, role: GuildRole.MEMBER },
      'lon-ton',
    );

    expect(me).toMatchObject({
      homeGuild: LON_TON,
      activeGuild: LON_TON,
      guilds: [],
    });
  });

  it('ADMIN đang chọn bang khác: bang đang chọn là bang đó, kèm danh sách mọi bang', async () => {
    const { service } = makeService({
      characters: {
        findByDiscordId: jest
          .fn()
          .mockResolvedValue({ ...ROW, role: GuildRole.ADMIN }),
      },
    });

    const me = await service.me(
      { ...PAYLOAD, role: GuildRole.ADMIN },
      'lon-ton',
    );

    expect(me).toMatchObject({
      homeGuild: GIANG_HO,
      activeGuild: LON_TON,
      guilds: [GIANG_HO, LON_TON],
    });
  });

  it('rescue admin không có hàng: không có bang của mình, đang ở bang mặc định', async () => {
    const { service } = makeService({});

    const me = await service.me({ ...PAYLOAD, sub: RESCUE_ID }, 'giang-ho');

    expect(me).toMatchObject({
      homeGuild: null,
      activeGuild: GIANG_HO,
      guilds: [GIANG_HO, LON_TON],
    });
  });
});

describe('AuthService - phiên mới bắt đầu ở bang của người dùng', () => {
  it('refresh: bang đang chọn là bang của thành viên', async () => {
    const { service, jwt } = makeService({
      characters: {
        findByDiscordId: jest
          .fn()
          .mockResolvedValue({ ...ROW, guildId: 'lon-ton' }),
      },
    });
    jwt.verifyAsync.mockResolvedValue({
      sub: '123456789012345678',
      role: GuildRole.MEMBER,
      type: 'refresh',
    });

    const tokens = await service.refresh({ refreshToken: 'r' });

    expect(tokens.user.activeGuild).toEqual(LON_TON);
  });
});

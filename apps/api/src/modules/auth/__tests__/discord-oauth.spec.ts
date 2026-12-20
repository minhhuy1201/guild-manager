import {
  buildAuthorizeUrl,
  exchangeCodeForProfile,
  readServerMember,
} from '../discord-oauth';

const config = {
  clientId: 'app-id',
  clientSecret: 'app-secret',
  redirectUri: 'http://localhost:3001/api/auth/discord/callback',
};

describe('buildAuthorizeUrl', () => {
  it('xin scope identify và guilds.members.read, mang theo state', () => {
    const url = new URL(buildAuthorizeUrl(config, 'state-token'));

    expect(url.origin + url.pathname).toBe(
      'https://discord.com/oauth2/authorize',
    );
    expect(url.searchParams.get('scope')).toBe('identify guilds.members.read');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('state')).toBe('state-token');
    expect(url.searchParams.get('redirect_uri')).toBe(config.redirectUri);
  });
});

describe('exchangeCodeForProfile', () => {
  afterEach(() => jest.restoreAllMocks());

  it('đổi code lấy token rồi đọc hồ sơ', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'discord-token' }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: '123456789012345678',
            username: 'meobeo',
            avatar: 'a1b2c3d4e5f6',
          }),
          { status: 200 },
        ),
      );

    await expect(exchangeCodeForProfile(config, 'auth-code')).resolves.toEqual({
      accessToken: 'discord-token',
      profile: {
        id: '123456789012345678',
        username: 'meobeo',
        avatar: 'a1b2c3d4e5f6',
      },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('nhận hồ sơ không có avatar — người dùng để ảnh mặc định của Discord', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'discord-token' }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: '123456789012345678',
            username: 'meobeo',
            avatar: null,
          }),
          { status: 200 },
        ),
      );

    // A missing avatar is not a broken profile: only `id` and `username` are required.
    await expect(exchangeCodeForProfile(config, 'auth-code')).resolves.toEqual({
      accessToken: 'discord-token',
      profile: {
        id: '123456789012345678',
        username: 'meobeo',
        avatar: null,
      },
    });
  });

  it('ném lỗi khi Discord từ chối đổi code', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response('{"error":"invalid_grant"}', { status: 400 }),
      );

    await expect(exchangeCodeForProfile(config, 'bad-code')).rejects.toThrow();
  });
});

describe('readServerMember', () => {
  afterEach(() => jest.restoreAllMocks());

  it('đọc role và nickname của người dùng trong server bằng token của họ', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ roles: ['1', '2'], nick: ' Mèo Béo ' }), {
        status: 200,
      }),
    );

    await expect(readServerMember('user-token', '999')).resolves.toEqual({
      roleIds: ['1', '2'],
      nick: 'Mèo Béo',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://discord.com/api/users/@me/guilds/999/member',
      { headers: { Authorization: 'Bearer user-token' } },
    );
  });

  it('coi nickname thiếu, null hay rỗng là không có nickname', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ roles: [] }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ roles: [], nick: '  ' }), {
          status: 200,
        }),
      );

    await expect(readServerMember('t', '999')).resolves.toMatchObject({
      nick: null,
    });
    await expect(readServerMember('t', '999')).resolves.toMatchObject({
      nick: null,
    });
  });

  it('trả null khi người dùng không ở trong server (404)', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response('{"code":10004}', { status: 404 }));

    await expect(readServerMember('t', '999')).resolves.toBeNull();
  });

  it('ném lỗi khi Discord lỗi, để sự cố không bị đọc thành "không ở server"', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response('{}', { status: 500 }));

    await expect(readServerMember('t', '999')).rejects.toThrow();
  });
});

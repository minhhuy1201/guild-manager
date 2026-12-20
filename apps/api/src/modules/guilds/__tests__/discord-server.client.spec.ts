import { BadGatewayException, Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';

import type { Env } from '../../../config';
import { DiscordServerClient } from '../discord-server.client';

const CONFIG = {
  get: (key: string) =>
    key === 'DISCORD_GUILD_ID' ? 'server-1' : 'bot-token-value',
} as unknown as ConfigService<Env, true>;

/**
 * Replace global fetch with a stub for one test.
 * @param response - What fetch should resolve to
 * @returns The jest mock, for assertions
 */
function stubFetch(response: { ok: boolean; status?: number; body?: unknown }) {
  const mock = jest.fn().mockResolvedValue({
    ok: response.ok,
    status: response.status ?? 200,
    text: () => Promise.resolve(JSON.stringify(response.body ?? '')),
    json: () => Promise.resolve(response.body),
  });

  global.fetch = mock as never;

  return mock;
}

describe('DiscordServerClient', () => {
  let logError: jest.SpyInstance;

  beforeEach(() => {
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('roles: đọc role của server bằng bot token, bỏ @everyone và role của bot', async () => {
    const fetchMock = stubFetch({
      ok: true,
      body: [
        { id: 'server-1', name: '@everyone', position: 0, managed: false },
        { id: 'r1', name: 'Giang Hồ', position: 2, managed: false },
        { id: 'r2', name: 'Bot', position: 5, managed: true },
        { id: 'r3', name: 'Lon Ton', position: 3, managed: false },
      ],
    });

    await expect(new DiscordServerClient(CONFIG).roles()).resolves.toEqual([
      { id: 'r3', name: 'Lon Ton' },
      { id: 'r1', name: 'Giang Hồ' },
    ]);

    const [url, init] = fetchMock.mock.calls[0] as [
      string,
      { headers: Record<string, string> },
    ];
    expect(url).toBe('https://discord.com/api/v10/guilds/server-1/roles');
    expect(init.headers.Authorization).toBe('Bot bot-token-value');
  });

  it('channels: chỉ kênh bot đăng được', async () => {
    const fetchMock = stubFetch({
      ok: true,
      body: [
        { id: 'c1', type: 0, name: 'bang-chien', position: 1 },
        { id: 'c2', type: 2, name: 'voice', position: 2 },
      ],
    });

    const channels = await new DiscordServerClient(CONFIG).channels();

    expect(channels.map((channel) => channel.id)).toEqual(['c1']);
    expect((fetchMock.mock.calls[0] as [string])[0]).toBe(
      'https://discord.com/api/v10/guilds/server-1/channels',
    );
  });

  it('Discord từ chối thì 502 với lời nhắc kiểm tra bot, cause vào log', async () => {
    stubFetch({ ok: false, status: 403, body: { message: 'Missing Access' } });

    const promise = new DiscordServerClient(CONFIG).roles();

    await expect(promise).rejects.toThrow(BadGatewayException);
    await expect(promise).rejects.toThrow('Kiểm tra bot còn trong server');
    expect(logError).toHaveBeenCalled();
  });

  it('mạng lỗi thì 502', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('timeout')) as never;

    await expect(new DiscordServerClient(CONFIG).channels()).rejects.toThrow(
      BadGatewayException,
    );
  });

  it('Discord trả hình dạng lạ thì 502, không đưa dữ liệu rác xuống dropdown', async () => {
    stubFetch({ ok: true, body: { message: 'not a list' } });

    await expect(new DiscordServerClient(CONFIG).roles()).rejects.toThrow(
      BadGatewayException,
    );
  });
});

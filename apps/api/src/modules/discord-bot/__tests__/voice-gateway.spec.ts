import { DiscordRestClient } from '../discord-rest';
import { VOICE_UNAVAILABLE } from '../voice-gateway';

const SERVER = 'server-1';
const VOICE = 'voice-1';
const ROLE = 'role-bang';

const CONFIG = {
  get: (key: string) => (key === 'DISCORD_GUILD_ID' ? SERVER : 'bot-token'),
} as never;

/** A gateway that plays the given frames once the client has identified. */
class FakeSocket {
  static frames: unknown[] = [];
  static last: FakeSocket | null = null;

  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  readonly sent: { op: number; d: { token: string; intents: number } }[] = [];
  isClosed = false;

  constructor(readonly url: string) {
    FakeSocket.last = this;
    queueMicrotask(() => this.emit({ op: 10, d: {} }));
  }

  emit(frame: unknown): void {
    if (!this.isClosed) this.onmessage?.({ data: JSON.stringify(frame) });
  }

  send(data: string): void {
    this.sent.push(JSON.parse(data) as (typeof this.sent)[number]);
    for (const frame of FakeSocket.frames) this.emit(frame);
  }

  close(): void {
    this.isClosed = true;
    this.onclose?.();
  }
}

/**
 * A `GUILD_CREATE` frame.
 * @param id - Server id
 * @returns The frame, with people in two voice channels and a bot
 */
function guildCreate(id = SERVER) {
  return {
    op: 0,
    t: 'GUILD_CREATE',
    d: {
      id,
      voice_states: [
        { user_id: '1', channel_id: VOICE },
        { user_id: '2', channel_id: VOICE },
        { user_id: '3', channel_id: VOICE },
        { user_id: '4', channel_id: 'voice-2' },
        { user_id: '6', channel_id: VOICE },
        { user_id: 'bot', channel_id: VOICE },
      ],
      members: [
        {
          nick: null,
          roles: [ROLE],
          user: { id: '1', username: 'u1', global_name: null },
        },
        {
          nick: null,
          roles: [ROLE],
          user: { id: '2', username: 'u2', global_name: 'Hai' },
        },
        {
          nick: 'Ba',
          roles: [ROLE],
          user: { id: '3', username: 'u3', global_name: 'X' },
        },
        { nick: 'Khác kênh', roles: [ROLE], user: { id: '4', username: 'u4' } },
        {
          nick: null,
          roles: [ROLE],
          user: { id: 'bot', username: 'nhạc', bot: true },
        },
        {
          nick: 'Không ở voice',
          roles: [ROLE],
          user: { id: '5', username: 'u5' },
        },
        {
          nick: 'Không role bang',
          roles: ['role-khac'],
          user: { id: '6', username: 'u6' },
        },
      ],
    },
  };
}

/**
 * Read the voice channel through the client.
 * @param frames - What the gateway sends after identify
 * @param remaining - Connections Discord still allows today
 * @returns The names
 */
function read(frames: unknown[], remaining = 1000): Promise<string[]> {
  FakeSocket.frames = frames;
  FakeSocket.last = null;
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: () =>
      Promise.resolve({
        url: 'wss://gateway.test',
        session_start_limit: { remaining },
      }),
  }) as never;

  return new DiscordRestClient(CONFIG).voiceChannelNames(VOICE, ROLE);
}

describe('DiscordRestClient.voiceChannelNames', () => {
  const realFetch = global.fetch;
  const realSocket = global.WebSocket;

  beforeEach(() => {
    global.WebSocket = FakeSocket as never;
  });

  afterEach(() => {
    global.fetch = realFetch;
    global.WebSocket = realSocket;
    jest.useRealTimers();
  });

  it('lấy tên hiển thị của người đúng kênh có role bang, bỏ bot, rồi ngắt kết nối', async () => {
    await expect(read([guildCreate()])).resolves.toEqual(['Ba', 'Hai', 'u1']);

    expect(FakeSocket.last?.isClosed).toBe(true);
    expect(FakeSocket.last?.sent).toHaveLength(1);
    expect(FakeSocket.last?.sent[0]).toMatchObject({
      op: 2,
      d: { token: 'bot-token', intents: 129 },
    });
  });

  // Seen on the real server: `members` repeats everyone in voice.
  it('Discord gửi trùng thành viên thì mỗi người vẫn chỉ một dòng', async () => {
    const frame = guildCreate();
    frame.d.members.push(...frame.d.members);

    await expect(read([frame])).resolves.toEqual(['Ba', 'Hai', 'u1']);
  });

  it('bỏ qua server khác mà bot cũng ở trong', async () => {
    await expect(
      read([guildCreate('server-2'), guildCreate()]),
    ).resolves.toHaveLength(3);
  });

  it('Discord từ chối phiên thì báo thử lại', async () => {
    await expect(read([{ op: 9, d: false }])).rejects.toThrow(
      VOICE_UNAVAILABLE,
    );
  });

  it('Discord im lặng thì dừng sau thời hạn, không treo function', async () => {
    jest.useFakeTimers();
    const result = expect(read([])).rejects.toThrow(VOICE_UNAVAILABLE);

    await jest.advanceTimersByTimeAsync(10_000);
    await result;

    expect(FakeSocket.last?.isClosed).toBe(true);
  });

  it('gần hết lượt kết nối trong ngày thì không mở gateway', async () => {
    await expect(read([guildCreate()], 49)).rejects.toThrow('quá nhiều lần');

    expect(FakeSocket.last).toBeNull();
  });
});

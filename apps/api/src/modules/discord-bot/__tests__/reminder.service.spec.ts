import { Logger } from '@nestjs/common';
import type { BattleSession } from '@guild/shared/schemas';

import { FixedClock } from '../../../common';
import type { MessagePayload } from '../commands/command.types';
import { DiscordApiError } from '../discord-rest';
import {
  reminderFailureText,
  reminderForbiddenText,
  reminderNoChannelText,
} from '../reminder-alert';
import { AdminAlertService } from '../admin-alert.service';
import { ReminderService } from '../reminder.service';

/** The active Guild every call in this spec acts in. */
const GUILD = 'giang-ho';

/** 09:00 Vietnam time on Friday 04/09/2026 - the morning of the Bang Chiến's 12:00 deadline. */
const NOW = new Date('2026-09-04T02:00:00.000Z');

/** 14:00 Vietnam time on Friday 04/09 - still the nudge day for the 12:00 deadline, now closed. */
const AFTERNOON = new Date('2026-09-04T07:00:00.000Z');

/**
 * A battle session carrying the fields the service reads.
 * @param overrides - Fields to change
 * @returns A session shaped like the API returns one
 */
function session(overrides: Partial<BattleSession> = {}): BattleSession {
  return {
    id: 'gw-giang-ho-2026-09-05',
    label: 'Thứ 7 · 20:00 · Bang Chiến',
    dateTime: '2026-09-05T13:00:00.000Z',
    // 12:00 Vietnam time on Friday 04/09 - from 12:00 onwards the nudge belongs to that morning.
    deadline: '2026-09-04T05:00:00.000Z',
    isAttendanceClosed: false,
    canReopenAttendance: false,
    isGuildWar: true,
    opponent: null,
    weekStart: '2026-08-30T17:00:00.000Z',
    attendanceCount: 0,
    matchCount: 2,
    formationMatchCount: 0,
    ...overrides,
  };
}

interface Options {
  adminChannelId?: string | null;
  adminChannelGet?: jest.Mock;
  /** The Guild's "Bang chiến" channel; null means none is picked. */
  battleChannelId?: string | null;
  sessions?: BattleSession[];
  records?: {
    characterId: string;
    sessionId: string;
    isPresent?: boolean;
    source?: 'answer' | 'leave' | 'auto';
  }[];
  members?: { id: string; name: string; discordId: string | null }[];
  now?: Date;
  /** Discord's refusal of every post into the battle channel. */
  postError?: Error;
  /** The Guilds the cron walks; defaults to Giang Hồ alone. */
  guildIds?: string[];
}

/** One message the bot posted. */
type Post = [channelId: string, payload: MessagePayload];

/** The channel a Guild picked as "Bang chiến" unless a test says otherwise. */
const BATTLE_CHANNEL = 'battle';

/**
 * Build the service around stubbed collaborators.
 * @param options - What each collaborator resolves to
 * @returns The service plus the mocks, for assertions
 */
function makeService(options: Options = {}) {
  const postMessage = jest.fn((channelId: string) =>
    options.postError && channelId.startsWith(BATTLE_CHANNEL)
      ? Promise.reject(options.postError)
      : Promise.resolve(),
  );
  const listByWeek = jest
    .fn()
    .mockResolvedValue(options.sessions ?? [session()]);
  // Both are stubbed so the suite reads the same records whichever one the service picks; which one
  // it must pick is asserted on its own.
  const getRecords = jest.fn().mockResolvedValue(options.records ?? []);
  const getRecordsForSessions = jest
    .fn()
    .mockResolvedValue(options.records ?? []);
  const get =
    options.adminChannelGet ??
    jest.fn(() =>
      Promise.resolve(
        options.adminChannelId === undefined ? '999' : options.adminChannelId,
      ),
    );
  const find = jest.fn(async (guildId: string, purpose: string) => {
    const channelId =
      purpose === 'ADMIN_ALERT'
        ? ((await get(guildId, purpose)) as string | null)
        : options.battleChannelId === undefined
          ? BATTLE_CHANNEL
          : options.battleChannelId;

    return { channelId, guildName: 'Mèo Mập Giang Hồ' };
  });
  const clock = new FixedClock(options.now ?? NOW);
  const listRowsInGuild = jest
    .fn()
    .mockResolvedValue(
      options.members ?? [{ id: 'meo-beo', name: 'Mèo Béo', discordId: '111' }],
    );
  const sweep = jest.fn().mockResolvedValue(0);
  const channels = { find };
  const service = new ReminderService(
    { listByWeek } as never,
    { getRecords, getRecordsForSessions } as never,
    { listRowsInGuild } as never,
    new AdminAlertService(channels as never, { postMessage } as never),
    channels as never,
    { postMessage } as never,
    clock,
    { get: () => 'https://mmgh-nth.vercel.app' } as never,
    { ids: () => Promise.resolve(options.guildIds ?? ['giang-ho']) } as never,
    { sweep } as never,
  );

  return {
    service,
    postMessage,
    find,
    listByWeek,
    listRowsInGuild,
    getRecords,
    getRecordsForSessions,
    get,
    sweep,
  };
}

/**
 * Every post a mocked `postMessage` received.
 * @param postMessage - The mock
 * @returns Channel and payload of each call, in order
 */
function postsOf(postMessage: jest.Mock): Post[] {
  return postMessage.mock.calls as Post[];
}

/**
 * The embed text of the first posted reminder.
 * @param postMessage - The mock
 * @returns The embed description
 */
function descriptionOf(postMessage: jest.Mock): string {
  return postsOf(postMessage)[0][1].embeds?.[0].description as string;
}

/** Discord's answer when the bot lacks a permission in the channel. */
const FORBIDDEN = new DiscordApiError(
  403,
  'battle',
  '{"code":50013,"message":"Missing Permissions"}',
);

/** Any other refusal. */
const SERVER_ERROR = new DiscordApiError(
  500,
  'battle',
  'Internal Server Error',
);

/** Two linked members, for the cases that need someone left after another is excluded. */
const TWO_MEMBERS = [
  { id: 'meo-beo', name: 'Mèo Béo', discordId: '111' },
  { id: 'cun', name: 'Cún', discordId: '222' },
];

describe('ReminderService.run', () => {
  it('đăng vào channel Bang chiến của bang, ping người thiếu', async () => {
    const { service, postMessage, find } = makeService();

    await expect(service.run(GUILD, 'today')).resolves.toEqual({
      status: 'sent',
      sessionCount: 1,
      missingCount: 1,
      unlinked: [],
    });
    expect(find).toHaveBeenCalledWith(GUILD, 'BANG_CHIEN');
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postsOf(postMessage)[0][0]).toBe(BATTLE_CHANNEL);
    expect(postsOf(postMessage)[0][1].content).toContain('<@111>');
  });

  it('chưa chọn channel mà có người cần nhắc: no-channel, không đăng gì', async () => {
    const { service, postMessage } = makeService({ battleChannelId: null });

    await expect(service.run(GUILD, 'today')).resolves.toEqual({
      status: 'no-channel',
    });
    expect(postMessage).not.toHaveBeenCalled();
  });

  it('chưa chọn channel nhưng không ai cần nhắc: nothing-due', async () => {
    const { service, find } = makeService({
      battleChannelId: null,
      records: [
        { characterId: 'meo-beo', sessionId: 'gw-giang-ho-2026-09-05' },
      ],
    });

    await expect(service.run(GUILD, 'today')).resolves.toEqual({
      status: 'nothing-due',
    });
    expect(find).not.toHaveBeenCalled();
  });

  it('Discord từ chối tin sau: ném lỗi, không gửi lại', async () => {
    const members = Array.from({ length: 300 }, (_, index) => ({
      id: `m${index}`,
      name: `M${index}`,
      discordId: `10000000000${String(index).padStart(7, '0')}`,
    }));
    const { service, postMessage } = makeService({ members });
    postMessage.mockResolvedValueOnce().mockRejectedValueOnce(SERVER_ERROR);

    await expect(service.run(GUILD, 'today')).rejects.toBe(SERVER_ERROR);
    expect(postMessage).toHaveBeenCalledTimes(2);
  });

  // The leave arrives as one more record from AttendanceService, so "has a record" stays the whole test.
  it('không nhắc người có lần nghỉ phủ trận, vẫn nhắc người khác', async () => {
    const { service, postMessage } = makeService({
      members: [
        { id: 'meo-beo', name: 'Mèo Béo', discordId: '111' },
        { id: 'cun', name: 'Cún', discordId: '222' },
      ],
      records: [
        {
          characterId: 'meo-beo',
          sessionId: 'gw-giang-ho-2026-09-05',
          isPresent: false,
          source: 'leave',
        },
      ],
    });

    await expect(service.run(GUILD, 'today')).resolves.toMatchObject({
      status: 'sent',
      missingCount: 1,
    });
    expect(postsOf(postMessage)[0][1].allowed_mentions).toEqual({
      users: ['222'],
    });
  });

  // Auto-attend arrives the same way as a leave: one more record from AttendanceService.
  it('không nhắc người đang bật tự động điểm danh, vẫn nhắc người khác', async () => {
    const { service, postMessage } = makeService({
      members: [
        { id: 'meo-beo', name: 'Mèo Béo', discordId: '111' },
        { id: 'cun', name: 'Cún', discordId: '222' },
      ],
      records: [
        {
          characterId: 'meo-beo',
          sessionId: 'gw-giang-ho-2026-09-05',
          isPresent: true,
          source: 'auto',
        },
      ],
    });

    await expect(service.run(GUILD, 'today')).resolves.toMatchObject({
      status: 'sent',
      missingCount: 1,
    });
    expect(postsOf(postMessage)[0][1].allowed_mentions).toEqual({
      users: ['222'],
    });
  });

  it('không gửi gì khi không ngày nào tới lượt nhắc hôm nay', async () => {
    const { service, postMessage } = makeService({
      // A 17:00 deadline on Thursday 10/09 - more than a day away.
      sessions: [session({ deadline: '2026-09-10T10:00:00.000Z' })],
    });

    await expect(service.run(GUILD, 'today')).resolves.toEqual({
      status: 'nothing-due',
    });
    expect(postMessage).not.toHaveBeenCalled();
  });

  // The new rule nudges on the deadline day too, so running /nhac-diem-danh by hand in the
  // afternoon meets a deadline that has already passed.
  it('bỏ trận đã quá hạn dù hôm nay là ngày nhắc của nó', async () => {
    const { service, postMessage } = makeService({
      now: AFTERNOON,
      sessions: [
        session(),
        // 18:00 Vietnam time on Friday 04/09 - still open.
        session({
          id: 's1',
          label: 'Thứ 6 · 20:30',
          isGuildWar: false,
          deadline: '2026-09-04T11:00:00.000Z',
        }),
      ],
    });

    await expect(service.run(GUILD, 'today')).resolves.toMatchObject({
      status: 'sent',
      sessionCount: 1,
    });
    const description = descriptionOf(postMessage);
    expect(description).not.toContain('Bang Chiến');
    expect(description).toContain('Thứ 6 · 20:30');
  });

  it('chỉ còn trận đã quá hạn thì không gửi gì', async () => {
    const { service, postMessage } = makeService({ now: AFTERNOON });

    await expect(service.run(GUILD, 'today')).resolves.toEqual({
      status: 'nothing-due',
    });
    expect(postMessage).not.toHaveBeenCalled();
  });

  it('không gửi gì khi mọi người đã trả lời', async () => {
    const { service, postMessage } = makeService({
      records: [
        { characterId: 'meo-beo', sessionId: 'gw-giang-ho-2026-09-05' },
      ],
    });

    await expect(service.run(GUILD, 'today')).resolves.toEqual({
      status: 'nothing-due',
    });
    expect(postMessage).not.toHaveBeenCalled();
  });

  // A record means they answered; isPresent is only what the answer said.
  it('người trả lời "Không" cũng tính là đã điểm danh', async () => {
    const { service, postMessage } = makeService({
      records: [
        {
          characterId: 'meo-beo',
          sessionId: 'gw-giang-ho-2026-09-05',
          isPresent: false,
        },
      ],
    });

    await expect(service.run(GUILD, 'today')).resolves.toEqual({
      status: 'nothing-due',
    });
    expect(postMessage).not.toHaveBeenCalled();
  });

  it('bỏ ngày đã đủ người, giữ ngày còn thiếu', async () => {
    const { service, postMessage } = makeService({
      sessions: [
        session(),
        session({ id: 's1', label: 'Thứ 5 · 20:30', isGuildWar: false }),
      ],
      records: [{ characterId: 'meo-beo', sessionId: 's1' }],
    });

    await expect(service.run(GUILD, 'today')).resolves.toMatchObject({
      status: 'sent',
      sessionCount: 1,
    });

    const description = descriptionOf(postMessage);
    expect(description).toContain('Bang Chiến');
    expect(description).not.toContain('Thứ 5 · 20:30');
  });

  it('bản ghi của người khác trong cùng ngày không tính là mình đã trả lời', async () => {
    const { service } = makeService({
      members: [
        { id: 'meo-beo', name: 'Mèo Béo', discordId: '111' },
        { id: 'cho-gay', name: 'Chó Gầy', discordId: '222' },
      ],
      records: [
        { characterId: 'meo-beo', sessionId: 'gw-giang-ho-2026-09-05' },
      ],
    });

    await expect(service.run(GUILD, 'today')).resolves.toMatchObject({
      status: 'sent',
      missingCount: 1,
    });
  });

  it('chỉ nhắc thành viên của bang được hỏi về ngày đánh của bang đó', async () => {
    const { service, listByWeek, listRowsInGuild } = makeService({});

    await service.run('lon-ton', 'today');

    expect(listByWeek).toHaveBeenCalledWith('lon-ton');
    expect(listRowsInGuild).toHaveBeenCalledWith('lon-ton');
  });

  it('một lượt nhắc chỉ suy ra tuần một lần', async () => {
    const { service, listByWeek, getRecords, getRecordsForSessions } =
      makeService({
        sessions: [
          session(),
          // A 17:00 deadline on Tuesday 08/09 - not yet due, but still inside the week being read.
          session({
            id: 's1',
            label: 'Thứ 5 · 20:30',
            isGuildWar: false,
            deadline: '2026-09-08T10:00:00.000Z',
          }),
        ],
      });

    await service.run(GUILD, 'today');

    expect(listByWeek).toHaveBeenCalledTimes(1);
    expect(getRecords).not.toHaveBeenCalled();
    // The whole week, not just the due days: narrowing what is read is a separate change.
    expect(getRecordsForSessions).toHaveBeenCalledWith(GUILD, [
      'gw-giang-ho-2026-09-05',
      's1',
    ]);
  });

  it('một người thiếu nhiều ngày chỉ được ping một lần và đếm một lần', async () => {
    const { service, postMessage } = makeService({
      members: TWO_MEMBERS,
      sessions: [
        session(),
        session({ id: 's1', label: 'Thứ 5 · 20:30', isGuildWar: false }),
      ],
      records: [{ characterId: 'cun', sessionId: 's1' }],
    });

    await expect(service.run(GUILD, 'today')).resolves.toMatchObject({
      sessionCount: 2,
      missingCount: 2,
    });

    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postsOf(postMessage)[0][1].content.match(/<@111>/g)).toHaveLength(1);
  });

  it('trả tên người chưa liên kết Discord, mỗi người một lần', async () => {
    const { service } = makeService({
      sessions: [
        session(),
        session({ id: 's1', label: 'Thứ 5 · 20:30', isGuildWar: false }),
      ],
      members: [{ id: 'c', name: 'Chim Sẻ', discordId: null }],
    });

    await expect(service.run(GUILD, 'today')).resolves.toEqual({
      status: 'sent',
      sessionCount: 2,
      missingCount: 1,
      unlinked: ['Chim Sẻ'],
    });
  });
});

describe('ReminderService.run - phạm vi cả tuần', () => {
  const sessions = [
    session(),
    // 13:00 Vietnam time on Saturday 05/09 - from 12:00 onwards the nudge day is that Saturday
    // morning, which is not today.
    session({
      id: 's1',
      label: 'Thứ 7 · 16:00',
      isGuildWar: false,
      deadline: '2026-09-05T06:00:00.000Z',
    }),
    // 12:00 Vietnam time on Wednesday 02/09 - past the deadline.
    session({
      id: 's2',
      label: 'Thứ 4 · 20:30',
      isGuildWar: false,
      deadline: '2026-09-02T05:00:00.000Z',
    }),
  ];

  it('nhắc cả trận chưa tới ngày nhắc, nhưng vẫn bỏ trận đã quá hạn', async () => {
    const { service, postMessage } = makeService({ sessions });

    await expect(service.run(GUILD, 'week')).resolves.toMatchObject({
      status: 'sent',
      sessionCount: 2,
      missingCount: 1,
    });
    const description = descriptionOf(postMessage);
    expect(description).toContain('Thứ 7 · 16:00');
    expect(description).not.toContain('Thứ 4 · 20:30');
  });

  it('cùng dữ liệu đó, phạm vi hôm nay chỉ nhắc trận tới ngày nhắc', async () => {
    const { service } = makeService({ sessions });

    await expect(service.run(GUILD, 'today')).resolves.toMatchObject({
      status: 'sent',
      sessionCount: 1,
    });
  });

  it('mọi trận trong tuần đã quá hạn thì không gửi gì', async () => {
    const { service, postMessage } = makeService({ sessions: [sessions[2]] });

    await expect(service.run(GUILD, 'week')).resolves.toEqual({
      status: 'nothing-due',
    });
    expect(postMessage).not.toHaveBeenCalled();
  });
});

describe('ReminderService.runScheduled', () => {
  it('cùng lần chạy xoá nhật ký quá hạn theo giờ của Clock', async () => {
    const { service, sweep } = makeService();

    await service.runScheduled();

    expect(sweep).toHaveBeenCalledWith(NOW);
  });

  it('xoá nhật ký thất bại không làm hỏng lượt nhắc', async () => {
    const { service, sweep } = makeService();
    sweep.mockRejectedValue(new Error('db down'));
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    await expect(service.runScheduled()).resolves.toMatchObject({
      'giang-ho': { status: 'sent' },
    });
  });

  it('đăng được: không đăng gì vào kênh admin, kể cả khi có người chưa liên kết', async () => {
    const { service, postMessage } = makeService({
      members: [{ id: 'c', name: 'Chim Sẻ', discordId: null }],
    });

    await expect(service.runScheduled()).resolves.toMatchObject({
      'giang-ho': { status: 'sent' },
    });
    expect(postsOf(postMessage).map(([channelId]) => channelId)).toEqual([
      BATTLE_CHANNEL,
    ]);
  });

  it('nothing-due: không đăng gì', async () => {
    const { service, postMessage } = makeService({ sessions: [] });

    await expect(service.runScheduled()).resolves.toEqual({
      'giang-ho': { status: 'nothing-due' },
    });
    expect(postMessage).not.toHaveBeenCalled();
  });

  it('no-channel: cảnh báo kênh admin, không tính là lỗi', async () => {
    const { service, postMessage } = makeService({ battleChannelId: null });

    await expect(service.runScheduled()).resolves.toEqual({
      'giang-ho': { status: 'no-channel' },
    });
    expect(postsOf(postMessage)).toEqual([
      ['999', { content: reminderNoChannelText() }],
    ]);
  });

  it('403: cảnh báo nêu quyền rồi ném lại lỗi gốc', async () => {
    const { service, postMessage } = makeService({ postError: FORBIDDEN });

    await expect(service.runScheduled()).rejects.toBe(FORBIDDEN);
    expect(postMessage).toHaveBeenLastCalledWith('999', {
      content: reminderForbiddenText(),
    });
  });

  it('lỗi khác: cảnh báo lỗi hệ thống rồi ném lại lỗi gốc', async () => {
    const { service, postMessage } = makeService({ postError: SERVER_ERROR });

    await expect(service.runScheduled()).rejects.toBe(SERVER_ERROR);
    expect(postMessage).toHaveBeenLastCalledWith('999', {
      content: reminderFailureText(),
    });
  });

  it('thiếu kênh admin: chỉ đăng tin nhắc, vẫn ném lỗi gốc', async () => {
    const { service, postMessage } = makeService({
      adminChannelId: null,
      postError: SERVER_ERROR,
    });

    await expect(service.runScheduled()).rejects.toBe(SERVER_ERROR);
    expect(postMessage).toHaveBeenCalledTimes(1);
  });

  it('gửi tin báo cũng lỗi: lỗi ném ra vẫn là lỗi gốc', async () => {
    const { service, postMessage } = makeService();
    postMessage
      .mockRejectedValueOnce(SERVER_ERROR)
      .mockRejectedValueOnce(new Error('discord down'));

    await expect(service.runScheduled()).rejects.toBe(SERVER_ERROR);
  });

  it('đọc kênh admin ném: lỗi ném ra vẫn là lỗi gốc', async () => {
    const adminChannelGet = jest.fn(() => Promise.reject(new Error('db down')));
    const { service } = makeService({
      adminChannelGet,
      postError: SERVER_ERROR,
    });

    await expect(service.runScheduled()).rejects.toBe(SERVER_ERROR);
  });

  it('chạy từng bang với bang của nó, alert về kênh admin của bang đó', async () => {
    const adminChannelGet = jest.fn((guildId: string) =>
      Promise.resolve(`admin-${guildId}`),
    );
    const { service, listByWeek, postMessage } = makeService({
      guildIds: ['giang-ho', 'lon-ton'],
      adminChannelGet,
      battleChannelId: null,
    });

    const outcomes = await service.runScheduled();

    expect(Object.keys(outcomes)).toEqual(['giang-ho', 'lon-ton']);
    expect(listByWeek.mock.calls.map((call: unknown[]) => call[0])).toEqual([
      'giang-ho',
      'lon-ton',
    ]);
    expect(postsOf(postMessage).map(([channelId]) => channelId)).toEqual([
      'admin-giang-ho',
      'admin-lon-ton',
    ]);
  });

  it('một bang ném: bang sau vẫn chạy, lỗi gốc của bang đầu được ném lại', async () => {
    const boom = new Error('boom');
    const { service, listByWeek, postMessage } = makeService({
      guildIds: ['giang-ho', 'lon-ton'],
    });
    listByWeek.mockRejectedValueOnce(boom);

    await expect(service.runScheduled()).rejects.toBe(boom);
    expect(listByWeek).toHaveBeenCalledTimes(2);
    expect(postsOf(postMessage).map(([channelId]) => channelId)).toEqual([
      '999',
      BATTLE_CHANNEL,
    ]);
  });
});

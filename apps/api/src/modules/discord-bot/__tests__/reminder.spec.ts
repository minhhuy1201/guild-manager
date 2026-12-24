import type { BattleSession } from '@guild/shared/schemas';

import type { MessagePayload } from '../commands/command.types';
import {
  MAX_CONTENT_LENGTH,
  MAX_EMBED_DESCRIPTION_LENGTH,
} from '../discord.constants';
import { buildReminder, type DueSession } from '../reminder';

const WEB_ORIGIN = 'https://mmgh-nth.vercel.app';

/**
 * A battle session carrying the fields the reminder reads.
 * @param overrides - Fields to change
 * @returns A session shaped like the API returns one
 */
function session(overrides: Partial<BattleSession> = {}): BattleSession {
  return {
    id: 'gw-2026-09-05',
    label: 'Thứ 7 · 20:00 · Bang Chiến',
    dateTime: '2026-09-05T13:00:00.000Z',
    // 17:00 Vietnam time on Thursday 03/09.
    deadline: '2026-09-03T10:00:00.000Z',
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

/** One due battle day with two linked members missing. */
const GUILD_WAR: DueSession = {
  session: session(),
  missing: [
    { name: 'Mèo Béo', discordId: '111' },
    { name: 'Cún Con', discordId: '222' },
  ],
};

/** A second due battle day, a scrim, missing one of the same people. */
const SCRIM: DueSession = {
  session: session({ id: 's1', label: 'Thứ 5 · 20:30', isGuildWar: false }),
  missing: [{ name: 'Mèo Béo', discordId: '111' }],
};

/**
 * The first message of a reminder, the one carrying the embed and the buttons.
 * @param due - Battle days with their missing members
 * @returns The first message body
 */
function firstMessage(due: DueSession[]): MessagePayload {
  return buildReminder(due, WEB_ORIGIN, 'lon-ton')[0];
}

describe('buildReminder', () => {
  // One message can cover a match closing today and one closing tomorrow morning, so the opening
  // line never names a day.
  it('câu mở đầu không nói hôm nay hay ngày mai', () => {
    expect(firstMessage([GUILD_WAR]).content).toMatch(
      /^⏰ \*\*Nhắc điểm danh\*\* - mấy ngày dưới đây sắp hết hạn điểm danh\.\n/,
    );
  });

  // Discord only notifies on mentions in the message text; a mention inside an embed wakes nobody.
  it('đặt mention trong content, không phải trong embed', () => {
    const payload = firstMessage([GUILD_WAR]);

    expect(payload.content).toContain('<@111>');
    expect(payload.content).toContain('<@222>');
    expect(payload.embeds?.[0].description).not.toContain('<@111>');
  });

  it('mỗi người chỉ mention một lần dù thiếu nhiều ngày', () => {
    const payload = firstMessage([GUILD_WAR, SCRIM]);

    expect(payload.content.match(/<@111>/g)).toHaveLength(1);
  });

  it('khoá allowed_mentions vào đúng những người được nhắc', () => {
    const payload = firstMessage([GUILD_WAR]);

    expect(payload.allowed_mentions).toEqual({ users: ['111', '222'] });
  });

  it('vừa một tin thì chỉ đăng một tin', () => {
    expect(
      buildReminder([GUILD_WAR, SCRIM], WEB_ORIGIN, 'lon-ton'),
    ).toHaveLength(1);
  });

  it('chỉ có người chưa liên kết Discord thì vẫn đăng tin, không ping ai', () => {
    const messages = buildReminder(
      [{ session: session(), missing: [{ name: 'Chim Sẻ', discordId: null }] }],
      WEB_ORIGIN,
      'lon-ton',
    );

    expect(messages).toHaveLength(1);
    expect(messages[0].content).not.toContain('<@');
    expect(messages[0].allowed_mentions).toEqual({ users: [] });
    expect(messages[0].embeds?.[0].description).toContain(
      'Chưa liên kết Discord: Chim Sẻ',
    );
  });

  it('mỗi ngày đánh một heading riêng, icon theo loại', () => {
    const description = firstMessage([GUILD_WAR, SCRIM]).embeds?.[0]
      .description as string;

    expect(description).toContain('### 🛡️ Thứ 7 · 20:00 · Bang Chiến');
    expect(description).toContain('### ⚔️ Thứ 5 · 20:30');
  });

  it('in hạn chót đã dựng thành chữ', () => {
    const description = firstMessage([GUILD_WAR]).embeds?.[0]
      .description as string;

    expect(description).toContain('17:00 · Thứ 5 (03/09)');
  });

  it('người chưa liên kết Discord hiện tên nhưng không lọt vào mention', () => {
    const due: DueSession = {
      session: session(),
      missing: [
        { name: 'Mèo Béo', discordId: '111' },
        { name: 'Chim Sẻ', discordId: null },
      ],
    };

    const payload = firstMessage([due]);
    const description = payload.embeds?.[0].description as string;

    expect(payload.allowed_mentions).toEqual({ users: ['111'] });
    expect(description).toContain('Chưa liên kết Discord: Chim Sẻ');
    expect(description).toContain('Mèo Béo');
  });

  // The number is attendance progress, not how many people could be pinged.
  it('số đếm tính cả người chưa liên kết Discord', () => {
    const due: DueSession = {
      session: session(),
      missing: [
        { name: 'Mèo Béo', discordId: '111' },
        { name: 'Chim Sẻ', discordId: null },
      ],
    };

    expect(firstMessage([due]).embeds?.[0].description).toContain(
      'còn 2 người',
    );
  });

  it('bỏ hẳn dòng "chưa liên kết" khi mọi người đều có Discord ID', () => {
    expect(firstMessage([GUILD_WAR]).embeds?.[0].description).not.toContain(
      'Chưa liên kết Discord',
    );
  });

  it('mang cùng hàng nút với thông báo tuần', () => {
    const row = firstMessage([GUILD_WAR]).components?.[0];

    expect(row?.components).toHaveLength(4);
    expect(row?.components[3]).toMatchObject({
      url: `${WEB_ORIGIN}/dang-nhap?redirect=%2Fdiem-danh%3Fbang%3Dlon-ton`,
    });
  });

  describe('giới hạn ký tự của Discord', () => {
    /**
     * A match day missing a great many people, enough to overflow both limits.
     * @param count - How many people are still missing
     * @returns The match day together with its missing list
     */
    function crowded(count: number): DueSession {
      return {
        session: session(),
        missing: Array.from({ length: count }, (_, index) => ({
          // Names as long as the guild's real ones, not 'a'.
          name: `Thành Viên Số ${index} Tên Hơi Dài`,
          // String concatenation rather than addition: 1e17 is past Number.MAX_SAFE_INTEGER, so
          // adding to it gives several indexes the same id and shrinks the set of missing people.
          discordId: `10000000000${String(index).padStart(7, '0')}`,
        })),
      };
    }

    const ids = crowded(500).missing.map((member) => member.discordId);

    /**
     * Every Discord ID a message's text mentions.
     * @param message - One message of the reminder
     * @returns The mentioned ids, in order
     */
    function pingedIn(message: MessagePayload): string[] {
      return [...message.content.matchAll(/<@(\d+)>/g)].map(
        (match) => match[1],
      );
    }

    it('tách nhiều tin: mỗi người được ping đúng một lần, không ai bị cắt', () => {
      const messages = buildReminder(
        [crowded(500), crowded(500)],
        WEB_ORIGIN,
        'lon-ton',
      );

      expect(messages.length).toBeGreaterThan(2);
      expect(messages.flatMap(pingedIn)).toEqual(ids);
    });

    it('mọi tin nằm trong giới hạn và không ping nào bị cắt đôi', () => {
      const messages = buildReminder([crowded(500)], WEB_ORIGIN, 'lon-ton');

      for (const message of messages) {
        expect(message.content.length).toBeLessThanOrEqual(MAX_CONTENT_LENGTH);
        expect(message.content.replace(/<@\d+>/g, '')).not.toMatch(/[<@>]/);
      }
    });

    it('tin kế tiếp chỉ gồm ping', () => {
      const [, ...rest] = buildReminder([crowded(500)], WEB_ORIGIN, 'lon-ton');

      for (const message of rest) {
        expect(message.content).toMatch(/^<@\d+>( <@\d+>)*$/);
        expect(message.embeds).toBeUndefined();
        expect(message.components).toBeUndefined();
      }
    });

    it('allowed_mentions của mỗi tin đúng bằng những người có trong tin đó', () => {
      for (const message of buildReminder(
        [crowded(500)],
        WEB_ORIGIN,
        'lon-ton',
      )) {
        expect(message.allowed_mentions).toEqual({ users: pingedIn(message) });
      }
    });

    it('tên trong embed bị cắt, kèm số người còn lại', () => {
      const description = firstMessage([crowded(300)]).embeds?.[0]
        .description as string;

      expect(description.length).toBeLessThanOrEqual(
        MAX_EMBED_DESCRIPTION_LENGTH,
      );
      expect(description).toMatch(/và \d+ người nữa/);
    });

    it('nhiều ngày dồn lại cũng không tràn', () => {
      const due = Array.from({ length: 40 }, () => crowded(120));

      const description = firstMessage(due).embeds?.[0].description as string;

      expect(description.length).toBeLessThanOrEqual(
        MAX_EMBED_DESCRIPTION_LENGTH,
      );
    });
  });
});

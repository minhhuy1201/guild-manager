import type { TeamNoticeReport } from '@guild/shared/schemas';

import { decodeTeamNoticeRetryId } from '../custom-id';
import {
  MAX_RETRY_BUTTONS,
  teamNoticeAlert,
  teamNoticeRetryReply,
} from '../team-notice-alert';

/** The 20:30 scrim of 19/08 the alerts below are about. */
const SESSION = {
  id: 'session-1',
  isGuildWar: false,
  dateTime: new Date('2026-08-19T13:30:00.000Z'),
};

/**
 * A report where everyone was reached, overridden per test.
 * @param overrides - The groups a test fills in
 * @returns The report
 */
function report(overrides: Partial<TeamNoticeReport> = {}): TeamNoticeReport {
  return {
    sentCount: 3,
    totalCount: 3,
    blocked: [],
    missingDiscordId: [],
    notPresent: [],
    unsent: [],
    ...overrides,
  };
}

/**
 * Every button's custom_id in the alert, decoded.
 * @param payload - The alert
 * @returns One decoded id per button, in order
 */
function retryIds(payload: ReturnType<typeof teamNoticeAlert>) {
  return (payload?.components ?? []).flatMap((row) =>
    row.components.map((component) =>
      'custom_id' in component
        ? decodeTeamNoticeRetryId(component.custom_id)
        : null,
    ),
  );
}

describe('teamNoticeAlert', () => {
  it('ai cũng nhận được thì không có cảnh báo', () => {
    expect(teamNoticeAlert(SESSION, report())).toBeNull();
  });

  it('người chưa điểm danh Có không tính là lỗi gửi', () => {
    const notPresent = [{ characterId: 'a', name: 'A', matchIndex: 1 }];

    expect(teamNoticeAlert(SESSION, report({ notPresent }))).toBeNull();
  });

  it('nêu trận, số tin đã gửi và tên từng nhóm', () => {
    const payload = teamNoticeAlert(
      SESSION,
      report({
        sentCount: 1,
        totalCount: 4,
        blocked: [{ characterId: 'b', name: '0nyx', matchIndex: 2 }],
        missingDiscordId: [{ characterId: 'c', name: 'Klein', matchIndex: 1 }],
        unsent: [{ characterId: 'd', name: 'Asuna', matchIndex: 1 }],
      }),
    );

    expect(payload?.content).toContain('SCRIM 20:30 19/08');
    expect(payload?.content).toContain('1/4');
    expect(payload?.content).toContain('0nyx (trận 2)');
    expect(payload?.content).toContain('Klein (trận 1)');
    expect(payload?.content).toContain('Asuna (trận 1)');
    expect(payload?.allowed_mentions).toEqual({ parse: [] });
  });

  it('chỉ người gửi lỗi mới có nút, gộp mọi trận của họ vào một nút', () => {
    const payload = teamNoticeAlert(
      SESSION,
      report({
        blocked: [{ characterId: 'b', name: '0nyx', matchIndex: 1 }],
        unsent: [
          { characterId: 'd', name: 'Asuna', matchIndex: 1 },
          { characterId: 'd', name: 'Asuna', matchIndex: 2 },
        ],
      }),
    );

    expect(retryIds(payload)).toEqual([
      { sessionId: 'session-1', characterId: 'd', matchIndexes: [1, 2] },
    ]);
  });

  it('quá số nút Discord cho phép thì cắt bớt và nói số người còn lại', () => {
    const unsent = Array.from(
      { length: MAX_RETRY_BUTTONS + 2 },
      (_, index) => ({
        characterId: `c${index}`,
        name: `Người ${index}`,
        matchIndex: 1,
      }),
    );

    const payload = teamNoticeAlert(SESSION, report({ unsent }));

    expect(retryIds(payload)).toHaveLength(MAX_RETRY_BUTTONS);
    expect(
      payload?.components?.every((row) => row.components.length <= 5),
    ).toBe(true);
    expect(payload?.content).toContain('Còn 2 người');
  });
});

describe('teamNoticeRetryReply', () => {
  it('gửi được hết thì báo số tin', () => {
    expect(
      teamNoticeRetryReply(report({ sentCount: 2, totalCount: 2 })).content,
    ).toBe('✅ Đã gửi lại 2 tin.');
  });

  it('người không còn trong đội hình thì nói không có gì để gửi', () => {
    expect(
      teamNoticeRetryReply(report({ sentCount: 0, totalCount: 0 })).content,
    ).toContain('không còn trong đội hình');
  });

  it('vẫn lỗi thì nêu tên và lý do', () => {
    const content = teamNoticeRetryReply(
      report({
        sentCount: 0,
        totalCount: 1,
        blocked: [{ characterId: 'b', name: '0nyx', matchIndex: 1 }],
      }),
    ).content;

    expect(content).toContain('0/1');
    expect(content).toContain('0nyx (trận 1)');
  });
});

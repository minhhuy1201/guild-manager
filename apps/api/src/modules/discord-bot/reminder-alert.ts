import { MAX_CONTENT_LENGTH } from './discord.constants';
import { takeWithinLimit } from './message-limits';

/** The three groups of people a direct message could not reach, each by name. */
export interface UndeliveredGroups {
  /** No Discord ID filled in, so there was nobody to message */
  unlinked: string[];
  /** Refuses DMs from the bot, or from the guild's members as a whole */
  blocked: string[];
  /** Not sent for any other reason: a rate limit, the time budget, a Discord error */
  unsent: string[];
}

/**
 * Heading of each group, in the order they are listed. `unsent` is the caller's: what to do about
 * a message that did not go out depends on which feature sent it.
 */
const GROUP_LABELS: readonly {
  key: Exclude<keyof UndeliveredGroups, 'unsent'>;
  label: string;
}[] = [
  { key: 'unlinked', label: 'Chưa liên kết Discord ID' },
  { key: 'blocked', label: 'Chặn DM từ bot hoặc từ server' },
];

/** Characters kept free for the lead line and the labels, so the names share what is left. */
const RESERVED_LENGTH = 300;

/**
 * Whether the run reached everyone it meant to.
 * @param groups - Who the run could not reach
 * @returns true when at least one person did not get their direct message
 */
export function hasUndelivered(groups: UndeliveredGroups): boolean {
  return [groups.unlinked, groups.blocked, groups.unsent].some(
    (names) => names.length > 0,
  );
}

/**
 * The lines naming who a direct message did not reach, one per non-empty group.
 *
 * Each group's names are trimmed to an equal share of one Discord message, so a crowded group
 * cannot push the others out and the whole text is always postable.
 *
 * @param groups - Who the run could not reach
 * @param unsentLabel - Heading of the `unsent` line, naming what to do about it
 * @returns One line per group that has anyone in it
 */
export function undeliveredLines(
  groups: UndeliveredGroups,
  unsentLabel: string,
): string[] {
  const labels = [
    ...GROUP_LABELS,
    { key: 'unsent', label: unsentLabel },
  ] as const;
  const present = labels.filter(({ key }) => groups[key].length > 0);
  const share = Math.floor(
    (MAX_CONTENT_LENGTH - RESERVED_LENGTH) / labels.length,
  );

  return present.map(({ key, label }) => {
    const names = takeWithinLimit(groups[key], {
      separator: ', ',
      limit: share,
      more: (count) => `và ${count} người nữa`,
    }).text;

    return `- ${label}: ${names}`;
  });
}

/** Where an admin picks the channel the reminder is posted in. */
const HOW_TO_PICK_CHANNEL =
  'ADMIN chọn trong Thiết lập / Bang hội, hoặc chạy /cau-hinh-kenh trong channel muốn dùng.';

/** What an admin grants the bot when Discord refuses the post. */
const HOW_TO_GRANT =
  'Bật View Channel, Send Messages, Embed Links cho bot ở channel đó.';

/** What `/nhac-diem-danh` answers when the Guild has no "Bang chiến" channel. */
export const REMINDER_NO_CHANNEL_REPLY = `Chưa nhắc được: chưa chọn channel "Bang chiến". ${HOW_TO_PICK_CHANNEL}`;

/** What `/nhac-diem-danh` answers when Discord refuses the post for lack of permission. */
export const REMINDER_FORBIDDEN_REPLY = `Chưa nhắc được: bot thiếu quyền ở channel Bang chiến. ${HOW_TO_GRANT}`;

/**
 * The admin alert for a scheduled reminder with people to remind and no channel to do it in.
 * @returns The sentence to post in the admin channel
 */
export function reminderNoChannelText(): string {
  return `⚠️ Nhắc điểm danh 9h chưa đăng được: chưa chọn channel "Bang chiến". ${HOW_TO_PICK_CHANNEL} Sau đó chạy /nhac-diem-danh để nhắc bù.`;
}

/**
 * The admin alert for a scheduled reminder Discord refused for lack of permission.
 * @returns The sentence to post in the admin channel
 */
export function reminderForbiddenText(): string {
  return `⚠️ Nhắc điểm danh 9h thất bại: bot thiếu quyền ở channel Bang chiến. ${HOW_TO_GRANT} Sau đó chạy /nhac-diem-danh để nhắc bù.`;
}

/**
 * The admin alert for a scheduled reminder that threw.
 * Never quotes the error itself - it may carry database detail; the log has it.
 * @returns The sentence to post in the admin channel
 */
export function reminderFailureText(): string {
  return '⚠️ Nhắc điểm danh 9h thất bại (lỗi hệ thống). Xem log Vercel, rồi chạy /nhac-diem-danh để nhắc bù.';
}

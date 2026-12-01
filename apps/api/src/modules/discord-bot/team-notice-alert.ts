import { battleHeading } from '@guild/shared/lib';
import type { TeamNoticeReport, TeamNoticeTarget } from '@guild/shared/schemas';

import type { ActionRow, MessagePayload } from './commands/command.types';
import { encodeTeamNoticeRetryId } from './custom-id';
import {
  BUTTON_STYLE,
  COMPONENT_TYPE,
  MAX_ACTION_ROWS,
} from './discord.constants';
import { hasUndelivered, undeliveredLines } from './reminder-alert';

/** Discord fits at most this many buttons in one action row. */
const BUTTONS_PER_ROW = 5;

/** Discord's limit on a button label. */
const MAX_BUTTON_LABEL_LENGTH = 80;

/** Most "Gửi lại" buttons one alert can carry: every row full. */
export const MAX_RETRY_BUTTONS = BUTTONS_PER_ROW * MAX_ACTION_ROWS;

/** What the alert's `unsent` line tells the admin to do about it. */
const UNSENT_LABEL = 'Chưa gửi được (bấm nút bên dưới để gửi lại)';

/** Put before a button's member name. */
const RETRY_LABEL_PREFIX = '🔁 ';

/** The battle day an alert is about. */
export interface TeamNoticeAlertSession {
  id: string;
  isGuildWar: boolean;
  dateTime: Date;
}

/** One member the alert offers to message again, with every match they were left out of. */
interface RetryTarget {
  characterId: string;
  name: string;
  matchIndexes: number[];
}

/**
 * A member and match as the alert lists them.
 * @param target - Who was not reached, for which match
 * @returns e.g. `Mèo Béo (trận 2)`
 */
function describe(target: TeamNoticeTarget): string {
  return `${target.name} (trận ${target.matchIndex})`;
}

/**
 * Fold the unsent notices into one entry per member, in the order they first appear.
 * @param unsent - The notices that did not go out
 * @returns One target per member
 */
function retryTargets(unsent: readonly TeamNoticeTarget[]): RetryTarget[] {
  const byMember = new Map<string, RetryTarget>();

  for (const target of unsent) {
    const known = byMember.get(target.characterId);

    byMember.set(target.characterId, {
      characterId: target.characterId,
      name: target.name,
      matchIndexes: [...(known?.matchIndexes ?? []), target.matchIndex],
    });
  }

  return [...byMember.values()];
}

/**
 * The rows of "Gửi lại" buttons, one button per member.
 * @param sessionId - The battle day the notices are about
 * @param targets - Members to offer, already capped at `MAX_RETRY_BUTTONS`
 * @returns Up to five full action rows
 */
function retryRows(sessionId: string, targets: RetryTarget[]): ActionRow[] {
  const rows: ActionRow[] = [];

  for (let start = 0; start < targets.length; start += BUTTONS_PER_ROW) {
    rows.push({
      type: COMPONENT_TYPE.actionRow,
      components: targets
        .slice(start, start + BUTTONS_PER_ROW)
        .map((target) => ({
          type: COMPONENT_TYPE.button,
          style: BUTTON_STYLE.secondary,
          label: `${RETRY_LABEL_PREFIX}${target.name}`.slice(
            0,
            MAX_BUTTON_LABEL_LENGTH,
          ),
          custom_id: encodeTeamNoticeRetryId({
            sessionId,
            characterId: target.characterId,
            matchIndexes: target.matchIndexes,
          }),
        })),
    });
  }

  return rows;
}

/**
 * The admin alert for Team notices that did not reach everyone.
 *
 * Lists the three groups the reminder's alert lists, and gives each member whose message merely
 * failed a button to send it again. Members placed without answering "Có" are left out: skipping
 * them is the formation's choice, not a delivery that failed. Someone who refuses DMs or has no Discord ID gets no button:
 * pressing it could only fail the same way.
 *
 * @param session - The battle day the notices are about
 * @param report - What the send answered
 * @returns The message to post, or null when everyone was reached
 */
export function teamNoticeAlert(
  session: TeamNoticeAlertSession,
  report: TeamNoticeReport,
): MessagePayload | null {
  const groups = {
    unlinked: report.missingDiscordId.map(describe),
    blocked: report.blocked.map(describe),
    unsent: report.unsent.map(describe),
  };

  if (!hasUndelivered(groups)) return null;

  const targets = retryTargets(report.unsent);
  const shown = targets.slice(0, MAX_RETRY_BUTTONS);
  const hidden = targets.length - shown.length;

  return {
    content: [
      `⚠️ Nhắn riêng đội hình ${battleHeading(session)}: đã gửi ${report.sentCount}/${report.totalCount} tin.`,
      ...undeliveredLines(groups, UNSENT_LABEL),
      ...(hidden > 0
        ? [`- Còn ${hidden} người không đủ chỗ đặt nút, gửi lại họ trên web.`]
        : []),
    ].join('\n'),
    components: retryRows(session.id, shown),
    // Names only: nobody listed here should be pinged by an alert about them.
    allowed_mentions: { parse: [] },
  };
}

/** What a retry's `unsent` line tells the admin to do about it. */
const RETRY_UNSENT_LABEL = 'Vẫn chưa gửi được';

/** Shown when the pressed button names nobody the saved line-up still places. */
const NOTHING_TO_RESEND =
  'Người này không còn trong đội hình đã lưu, không có tin nào để gửi lại.';

/**
 * The private answer to a "Gửi lại" press: what the retry sent and, for anyone it still missed, why.
 * @param report - What the retry answered
 * @returns The message that replaces the "thinking" state
 */
export function teamNoticeRetryReply(report: TeamNoticeReport): MessagePayload {
  if (report.totalCount === 0) return { content: NOTHING_TO_RESEND };

  if (report.sentCount === report.totalCount) {
    return { content: `✅ Đã gửi lại ${report.sentCount} tin.` };
  }

  const notPresent = report.notPresent.map(describe);

  return {
    content: [
      `⚠️ Gửi lại được ${report.sentCount}/${report.totalCount} tin.`,
      ...undeliveredLines(
        {
          unlinked: report.missingDiscordId.map(describe),
          blocked: report.blocked.map(describe),
          unsent: report.unsent.map(describe),
        },
        RETRY_UNSENT_LABEL,
      ),
      ...(notPresent.length > 0
        ? [`- Không còn điểm danh Có: ${notPresent.join(', ')}`]
        : []),
    ].join('\n'),
    allowed_mentions: { parse: [] },
  };
}

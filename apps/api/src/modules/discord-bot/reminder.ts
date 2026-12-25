import type { BattleSession, GuildId } from '@guild/shared/schemas';

import { formatDeadlineLabel } from '../battle-sessions/battle-sessions.public';
import type { MessagePayload } from './commands/command.types';
import {
  EMBED_COLOR,
  MAX_CONTENT_LENGTH,
  MAX_EMBED_DESCRIPTION_LENGTH,
} from './discord.constants';
import { buildEntryButtons } from './entry-buttons';
import { takeWithinLimit } from './message-limits';

const TITLE = '⏰ CHƯA ĐIỂM DANH';

// Says neither "today" nor "tomorrow": one message can hold a deadline closing this afternoon and one
// closing tomorrow morning, and every block already prints its full deadline.
const LEAD = '⏰ **Nhắc điểm danh** - mấy ngày dưới đây sắp hết hạn điểm danh.';

const FOOTER = 'Guild Manager';

const MENTION_SEPARATOR = ' ';

/** Blank line between day blocks: Discord collapses a heading against the line above it. */
const BLOCK_SEPARATOR = '\n\n';

/**
 * Characters reserved in each day's block for everything that is not a name: the heading, the
 * deadline line, and the "Chưa liên kết Discord:" prefix. Generous on purpose - the outer trim is
 * what guarantees the message is valid, this only decides how the budget is shared out.
 */
const BLOCK_RESERVE = 200;

/**
 * How many characters one day's block may spend on each of its two name lists.
 *
 * Split evenly across the due days so three crowded days still produce three readable blocks
 * instead of one long one and two counts.
 *
 * @param dayCount - How many battle days the message covers
 * @returns The character budget for one name list
 */
function nameBudget(dayCount: number): number {
  const perDay = Math.floor(MAX_EMBED_DESCRIPTION_LENGTH / dayCount);

  // Two lists per day: the people who can be mentioned, and the people who cannot.
  return Math.max(0, Math.floor((perDay - BLOCK_RESERVE) / 2));
}

/**
 * Join names, naming the count of anyone who did not fit.
 * @param names - Member names
 * @param limit - Characters available
 * @returns The joined names, within budget
 */
function joinNames(names: string[], limit: number): string {
  return takeWithinLimit(names, {
    separator: ', ',
    limit,
    more: (count) => `và ${count} người nữa`,
  }).text;
}

/** One member who has not answered for a battle day. */
export interface MissingMember {
  name: string;
  /** null when no admin has filled in their Discord ID yet - they cannot be mentioned. */
  discordId: string | null;
}

/** One battle day due in this reminder run, with everyone still missing from it. */
export interface DueSession {
  session: BattleSession;
  missing: MissingMember[];
}

/**
 * One battle day as a block of the embed.
 *
 * The day's name is a `###` heading: Discord renders it visibly larger than body text, which is the
 * only size control an embed offers, and a heading always starts its own line. The label itself is
 * the one the backend already built (`formatSessionLabel`), never rebuilt here.
 *
 * Names, not mentions: a mention inside an embed notifies nobody, so spending its characters here
 * would only make the message longer. The pings live in `content`.
 *
 * Both name lists are trimmed: a guild of a few hundred would otherwise put one day's block past
 * the 4096 characters an embed description is allowed, and Discord answers 400 for the whole message.
 *
 * @param due - The battle day and who is missing from it
 * @param limit - Characters this block may spend on each of its name lists
 * @returns Heading, a detail line, the names, and the unlinked line when there is one
 */
function toBlock(due: DueSession, limit: number): string {
  const icon = due.session.isGuildWar ? '🛡️' : '⚔️';
  const deadline = formatDeadlineLabel(new Date(due.session.deadline));

  const linked = due.missing.filter((member) => member.discordId !== null);
  const unlinked = due.missing.filter((member) => member.discordId === null);

  const lines = [
    `### ${icon} ${due.session.label}`,
    `⏳ Hạn: ${deadline} · 👥 còn ${due.missing.length} người`,
    joinNames(
      linked.map((member) => member.name),
      limit,
    ),
  ];

  // Named rather than dropped: nobody can ping them, so an admin has to - and has to know they
  // exist before they can.
  if (unlinked.length > 0) {
    lines.push(
      `Chưa liên kết Discord: ${joinNames(
        unlinked.map((member) => member.name),
        limit,
      )}`,
    );
  }

  return lines.filter((line) => line.length > 0).join('\n');
}

/**
 * Every Discord ID to ping, each exactly once.
 *
 * The union rather than a list per battle day: somebody missing three days would otherwise be
 * mentioned three times, and notified as if three people had nudged them.
 *
 * @param due - The due battle days
 * @returns Discord IDs, in the order they were first met
 */
function mentionedIds(due: readonly DueSession[]): string[] {
  const ids = due.flatMap((day) =>
    day.missing
      .map((member) => member.discordId)
      .filter((id): id is string => id !== null),
  );

  return [...new Set(ids)];
}

/**
 * Share the pings out over as many messages as they need. A mention is never cut in two and nobody
 * is left out: trimming a name from the embed costs a reader little, trimming a ping means that
 * person is not reminded.
 *
 * @param ids - Discord IDs to ping
 * @returns The IDs of each message, at least one group even when there is nobody to ping
 */
function pingGroups(ids: readonly string[]): string[][] {
  const groups: string[][] = [[]];
  // The first message also carries the lead line and the newline joining it to the mentions.
  let room = MAX_CONTENT_LENGTH - LEAD.length - 1;
  let used = 0;

  for (const id of ids) {
    const length = mention(id).length;
    const added = used === 0 ? length : MENTION_SEPARATOR.length + length;

    if (used + added > room) {
      groups.push([id]);
      room = MAX_CONTENT_LENGTH;
      used = length;
      continue;
    }

    groups[groups.length - 1].push(id);
    used += added;
  }

  return groups;
}

/**
 * A ping as Discord reads it in message text.
 * @param id - Discord ID
 * @returns The mention
 */
function mention(id: string): string {
  return `<@${id}>`;
}

/**
 * Build the Attendance reminder a Guild's battle channel receives.
 *
 * Pure: everything it shows arrives in `due`, so the whole layout is testable without a database.
 * The mentions live in `content` rather than inside the embed, because Discord only notifies people
 * for mentions in the message text. Each message may ping only the people it mentions.
 *
 * @param due - Battle days due in this run, each with everyone still missing. Never
 *   empty, and never carrying an empty `missing`: `ReminderService` drops those first, so a message
 *   that says nothing is never built
 * @param webOrigin - Origin of the web app, for the link button
 * @param guildId - Guild being reminded, for the link button
 * @returns The messages to post in order: the first carries the embed and the buttons, any further
 *   one only the pings that did not fit
 */
export function buildReminder(
  due: readonly DueSession[],
  webOrigin: string,
  guildId: GuildId,
): MessagePayload[] {
  const [first, ...rest] = pingGroups(mentionedIds(due));

  const description = takeWithinLimit(
    due.map((day) => toBlock(day, nameBudget(due.length))),
    {
      separator: BLOCK_SEPARATOR,
      limit: MAX_EMBED_DESCRIPTION_LENGTH,
      more: (count) => `… và ${count} ngày đánh nữa, xem trên web.`,
    },
  ).text;
  const mentions = first.map(mention).join(MENTION_SEPARATOR);

  return [
    {
      content: mentions ? `${LEAD}\n${mentions}` : LEAD,
      embeds: [
        {
          title: TITLE,
          description,
          color: EMBED_COLOR,
          footer: { text: FOOTER },
        },
      ],
      components: [buildEntryButtons(webOrigin, guildId)],
      allowed_mentions: { users: first },
    },
    ...rest.map((ids) => ({
      content: ids.map(mention).join(MENTION_SEPARATOR),
      allowed_mentions: { users: ids },
    })),
  ];
}

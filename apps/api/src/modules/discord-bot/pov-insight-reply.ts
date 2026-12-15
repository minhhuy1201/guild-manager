import { formatVnDayMonth, formatVnTime } from '@guild/shared/lib';
import type { PovInsight, PovInsightLine } from '@guild/shared/schemas';

import { NOT_LINKED } from './attendance-board';
import type {
  CommandDeps,
  CommandReply,
  MessagePayload,
} from './commands/command.types';
import { EMBED_COLOR, MAX_EMBED_DESCRIPTION_LENGTH } from './discord.constants';
import { takeWithinLimit } from './message-limits';
import { ephemeral, ephemeralText } from './reply';

/** Shown when no one has opened the POV yet. */
const NO_VIEWS = 'Chưa có ai xem POV này.';

/** Shown for an Insight button this build cannot read. */
export const STALE_INSIGHT =
  'Nút Insight này không còn dùng được. Mở POV trên web để xem Insight.';

const TITLE = '👁️ Insight - ai đã xem POV này';

/**
 * One viewer's line: "Name - 3 lần - gần nhất 13/12 22:00".
 * @param line - The viewer's Insight line
 * @returns The line, in Vietnam time
 */
function viewerLine(line: PovInsightLine): string {
  const last = new Date(line.lastViewedAt);

  return `${line.viewerName} - ${line.views} lần - gần nhất ${formatVnDayMonth(last)} ${formatVnTime(last)}`;
}

/**
 * The Insight message: an embed with one line per viewer, latest first, trimmed to one embed
 * description with a count of the viewers left out. With no viewers it is only a sentence.
 * @param insight - The POV's Insight
 * @returns The message body, never over Discord's embed description limit
 */
export function buildPovInsightMessage(insight: PovInsight): MessagePayload {
  if (insight.lines.length === 0) return { content: NO_VIEWS };

  const lines = takeWithinLimit(insight.lines.map(viewerLine), {
    separator: '\n',
    limit: MAX_EMBED_DESCRIPTION_LENGTH,
    more: (count) => `... và ${count} người xem khác`,
  });

  return {
    content: '',
    embeds: [{ title: TITLE, description: lines.text, color: EMBED_COLOR }],
  };
}

/**
 * Answer an "Insight" press: the viewer list, private to the presser. `PovService.insight` refuses
 * anyone but the submitter and an Admin, and the router turns that refusal into its sentence.
 * @param discordId - Discord ID of the presser
 * @param povId - The POV the button belongs to
 * @param deps - Shared bot dependencies
 * @returns A private reply
 */
export async function povInsightReply(
  discordId: string,
  povId: string,
  deps: CommandDeps,
): Promise<CommandReply> {
  const resolved = await deps.actors.resolve(discordId);

  if (!resolved?.character) return ephemeralText(NOT_LINKED);

  const insight = await deps.povs.insight(
    { memberId: resolved.character.id, role: resolved.actor.role },
    povId,
  );

  return ephemeral(buildPovInsightMessage(insight));
}

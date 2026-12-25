import { povSubmitSchema, type PovSubmitOutcome } from '@guild/shared/schemas';

import { NOT_LINKED } from '../attendance-board';
import {
  COMMAND_OPTION_TYPE,
  INTERACTION_RESPONSE_TYPE,
} from '../discord.constants';
import { callerDiscordId, commandOptionValue } from '../interaction.schema';
import { invalidOptionReply } from '../invalid-option-reply';
import { ephemeralText } from '../reply';
import type {
  AutocompleteReply,
  CommandReply,
  SlashCommand,
} from './command.types';

const MATCH_OPTION = 'tran';
const LINK_OPTION = 'link';

/** Separates the two halves of a `tran` value; battle day ids never contain a colon. */
const MATCH_SEPARATOR = ':';

const INVALID_MATCH =
  'Trận không hợp lệ. Gõ vài chữ ở mục "tran" rồi chọn một trận trong danh sách gợi ý.';
const INVALID_LINK =
  'Link không hợp lệ. Dán một link bắt đầu bằng http hoặc https.';
const SUBMITTED = 'Đã nộp';
const NO_CHANNEL_REASON = 'chưa cấu hình kênh POV';
const DISCORD_FAILED_REASON = 'Discord từ chối tin nhắn';

/**
 * Encode a match as the value of the `tran` option.
 * @param sessionId - Battle day id
 * @param matchIndex - 1-based match of that day
 * @returns The option value
 */
function encodeMatch(sessionId: string, matchIndex: number): string {
  return `${sessionId}${MATCH_SEPARATOR}${matchIndex}`;
}

/**
 * Read a `tran` value back. Discord checks a typed value against the suggestions only in the
 * client, so a caller can send anything.
 * @param value - The option value
 * @returns The match, or null when the value is not one `encodeMatch` produces
 */
function decodeMatch(
  value: string,
): { sessionId: string; matchIndex: number } | null {
  const cut = value.lastIndexOf(MATCH_SEPARATOR);
  const sessionId = value.slice(0, cut);
  const matchIndex = Number(value.slice(cut + 1));

  if (cut < 1 || !Number.isInteger(matchIndex)) return null;

  return { sessionId, matchIndex };
}

/**
 * The sentence that answers a submission.
 * @param outcome - What `submitAndPost` returned
 * @returns The reply text
 */
function submitReplyText(outcome: PovSubmitOutcome): string {
  if (outcome.posted) return SUBMITTED;

  const reason =
    outcome.reason === 'NO_CHANNEL' ? NO_CHANNEL_REASON : DISCORD_FAILED_REASON;

  return `${SUBMITTED}, nhưng chưa đăng được tin: ${reason}`;
}

/**
 * Submit a POV for one of the recent matches.
 *
 * The business rules (started match, replacing an earlier link) live in `PovService`; this file
 * only decodes the options and words the answer. A refusal from the service is an `HttpException`
 * the router already turns into an ephemeral sentence.
 */
export const povCommand: SlashCommand = {
  definition: {
    name: 'pov',
    description: 'Nộp link POV của một trận',
    options: [
      {
        name: MATCH_OPTION,
        description: 'Trận đã đánh trong 2 tuần gần nhất',
        type: COMMAND_OPTION_TYPE.string,
        required: true,
        autocomplete: true,
      },
      {
        name: LINK_OPTION,
        description: 'Link video POV',
        type: COMMAND_OPTION_TYPE.string,
        required: true,
      },
    ],
  },

  execute: async (interaction, deps): Promise<CommandReply> => {
    const typedMatch = commandOptionValue(interaction, MATCH_OPTION);
    if (!typedMatch) return invalidOptionReply(interaction, MATCH_OPTION);

    const match = decodeMatch(typedMatch);
    if (!match) return ephemeralText(INVALID_MATCH);

    const url = commandOptionValue(interaction, LINK_OPTION);
    if (!url) return invalidOptionReply(interaction, LINK_OPTION);

    const resolved = await deps.actors.resolve(callerDiscordId(interaction));
    if (!resolved?.character) return ephemeralText(NOT_LINKED);

    const input = povSubmitSchema.safeParse({
      ...match,
      url,
    });

    if (!input.success) {
      const field = input.error.issues[0]?.path[0];

      return ephemeralText(field === 'url' ? INVALID_LINK : INVALID_MATCH);
    }

    const outcome = await deps.povAnnouncer.submitAndPost(
      resolved.guildId,
      {
        memberId: resolved.character.id,
        role: resolved.actor.role,
        capabilities: resolved.actor.capabilities,
      },
      input.data,
    );

    return ephemeralText(submitReplyText(outcome));
  },

  autocomplete: async (interaction, deps): Promise<AutocompleteReply> => {
    const typed =
      interaction.data.options?.find((option) => option.focused)?.value ?? '';
    // Someone the bot does not know gets an empty list: `execute` refuses them with the reason.
    const resolved = await deps.actors.resolve(callerDiscordId(interaction));
    const matches = resolved
      ? await deps.povs.recentMatches(resolved.guildId, typed)
      : [];

    return {
      type: INTERACTION_RESPONSE_TYPE.applicationCommandAutocompleteResult,
      data: {
        choices: matches.map((match) => ({
          name: match.label,
          value: encodeMatch(match.sessionId, match.matchIndex),
        })),
      },
    };
  },
};

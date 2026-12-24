import { NOT_LINKED } from '../attendance-board';
import { requireRole } from '../discord-config';
import {
  EMBED_COLOR,
  MAX_CONTENT_LENGTH,
  MAX_EMBED_DESCRIPTION_LENGTH,
} from '../discord.constants';
import { callerDiscordId } from '../interaction.schema';
import { takeWithinLimit } from '../message-limits';
import { deferredEphemeral, ephemeralText } from '../reply';
import type {
  CommandResult,
  MessagePayload,
  SlashCommand,
} from './command.types';

const NOBODY =
  'Không có ai mang role bang của bạn trong voice channel này. Gõ lệnh ngay trong khung chat của voice channel cần lấy danh sách.';

const FENCE = '```';

/**
 * The names in a code block, one per line, ready to paste into a wheel spinner.
 * @param names - Display names
 * @returns The message; the list moves to an embed, which holds twice as much, when it is long
 */
function snapshotMessage(names: readonly string[]): MessagePayload {
  if (names.length === 0) return { content: NOBODY };

  const total = `Tổng: ${names.length} người`;
  // A fence inside a name would end the block early.
  const lines = names.map((name) => name.replaceAll(FENCE, "'''"));
  const block = (text: string) => `${FENCE}\n${text}\n${FENCE}`;
  const content = `${total}\n${block(lines.join('\n'))}`;

  if (content.length <= MAX_CONTENT_LENGTH) return { content };

  const { text } = takeWithinLimit(lines, {
    separator: '\n',
    limit: MAX_EMBED_DESCRIPTION_LENGTH - block('').length,
    more: (count) => `(còn ${count} người không hiện hết)`,
  });

  return {
    content: '',
    embeds: [{ title: total, description: block(text), color: EMBED_COLOR }],
  };
}

/**
 * List who of the caller's Guild is in the voice channel whose chat the command is typed in.
 *
 * Open to every linked member: whoever can type in that chat already sees who is in the channel.
 * Nothing is stored.
 */
export const voiceSnapshotCommand: SlashCommand<CommandResult> = {
  definition: {
    name: 'voice-snapshot',
    description:
      'Lấy tên người bang mình đang ở voice channel này để dán vào vòng quay',
  },

  execute: async (interaction, deps): Promise<CommandResult> => {
    const caller = await deps.actors.resolve(callerDiscordId(interaction));
    if (!caller) return ephemeralText(NOT_LINKED);

    return deferredEphemeral(async () => {
      const roleId = requireRole(await deps.channels.config(caller.guildId));

      return snapshotMessage(
        await deps.rest.voiceChannelNames(interaction.channel_id, roleId),
      );
    });
  },
};

import {
  BotChannelPurpose,
  GrantableCommand,
  GuildRole,
} from '@guild/shared/enums';
import type { GuildDiscordConfig, GuildId } from '@guild/shared/schemas';

import type { ResolvedActor } from '../actor-resolver';
import { requireChannel } from '../discord-config';
import { COMMAND_OPTION_TYPE } from '../discord.constants';
import { guildOptionDefinition, requestedGuild } from '../guild-option';
import {
  type ApplicationCommandInteraction,
  commandOptionValue,
} from '../interaction.schema';
import { publicMessage } from '../reply';
import { requireCommand } from '../require-command';
import type { CommandDeps, CommandReply, SlashCommand } from './command.types';

/** Option names, used both when registering and when reading the invocation. */
const MEMBER_OPTION = 'nguoi';
const SECT_OPTION = 'luu-phai';

/**
 * The welcome itself.
 *
 * "Chat bang ở đây nha" carries no channel mention on purpose: the message is posted in that very
 * channel, so "ở đây" already points at it.
 *
 * @param newMemberId - Discord ID of the member being welcomed
 * @param sectChannelId - Channel of the member's sect, picked when the command was typed
 * @param discord - The welcoming Guild's configuration, holding the three channels it links
 * @returns The message text, ready to post
 * @throws ConflictException naming the Guild and the channel when one of the three is not picked
 */
function buildWelcome(
  newMemberId: string,
  sectChannelId: string,
  discord: GuildDiscordConfig,
): string {
  const bangChien = requireChannel(discord, BotChannelPurpose.BANG_CHIEN);
  const nghichThuyHan = requireChannel(
    discord,
    BotChannelPurpose.NGHICH_THUY_HAN,
  );
  const khamAcc = requireChannel(discord, BotChannelPurpose.KHAM_ACC);

  return [
    `Chào mừng <@${newMemberId}> gia nhập bang!`,
    '- Chat bang ở đây nha',
    `- Các thông báo thì ở <#${bangChien}> , <#${nghichThuyHan}>`,
    `- Chat lưu phái <#${sectChannelId}>`,
    `- Bây giờ ông vào <#${khamAcc}> để up gear nhé`,
  ].join('\n');
}

/**
 * The Guild whose channels the welcome links: an Admin's `bang` choice, else the Guild of the person
 * welcomed, else the caller's own. Anyone but an Admin always welcomes into their own.
 *
 * @param interaction - The command invocation, holding the raw `bang` option
 * @param deps - The services the command may use
 * @param caller - The resolved caller, whose `guildId` already carries an Admin's `bang` choice
 * @param newMemberId - Discord ID of the member being welcomed
 * @returns The Guild to read the channels of
 */
async function welcomingGuild(
  interaction: ApplicationCommandInteraction,
  deps: CommandDeps,
  caller: ResolvedActor,
  newMemberId: string,
): Promise<GuildId> {
  const isAdmin = caller.actor.role === GuildRole.ADMIN;

  if (!isAdmin || requestedGuild(interaction)) return caller.guildId;

  const member = await deps.characters.findByDiscordId(newMemberId);

  // Most newcomers have no Character yet.
  return member?.guildId ?? caller.guildId;
}

/**
 * Welcome a new member and point them at the channels they need — an Admin, or a Manager granted this command.
 *
 * The role is checked here rather than left to a service, because the reply *is* the effect — by
 * the time anything downstream could refuse, the message would already be in the channel. Same
 * reason it is public rather than ephemeral: an ephemeral message reaches only whoever typed the
 * command, and the whole point is that the new member is mentioned, and so notified.
 */
export const chaoMungCommand: SlashCommand = {
  definition: {
    name: 'chao-mung',
    description:
      'Chào một thành viên mới và chỉ họ các channel cần biết (cần được cấp quyền)',
    options: [
      {
        name: MEMBER_OPTION,
        description: 'Thành viên mới cần chào',
        type: COMMAND_OPTION_TYPE.user,
        required: true,
      },
      {
        name: SECT_OPTION,
        description: 'Channel chat lưu phái của thành viên đó',
        type: COMMAND_OPTION_TYPE.channel,
        required: true,
      },
      {
        ...guildOptionDefinition,
        description:
          'Chỉ Admin: bang cần thao tác (mặc định là bang của người được chào)',
      },
    ],
  },

  execute: async (interaction, deps): Promise<CommandReply> => {
    const check = await requireCommand(
      interaction,
      deps,
      GrantableCommand.CHAO_MUNG,
    );

    if (!check.ok) return check.reply;

    const newMemberId = commandOptionValue(interaction, MEMBER_OPTION);
    const sectChannelId = commandOptionValue(interaction, SECT_OPTION);

    // Discord enforces `required: true`, so an empty value means the registered definition and this
    // build disagree — name the option, the fix is `pnpm --filter api discord:register`. Two guard
    // clauses rather than a loop: a loop narrows neither value, and each one would need a `!`.
    if (!newMemberId) {
      throw new Error(`Thiếu option ${MEMBER_OPTION} của /chao-mung.`);
    }

    if (!sectChannelId) {
      throw new Error(`Thiếu option ${SECT_OPTION} của /chao-mung.`);
    }

    const guildId = await welcomingGuild(
      interaction,
      deps,
      check.caller,
      newMemberId,
    );
    const discord = await deps.channels.config(guildId);

    return publicMessage({
      content: buildWelcome(newMemberId, sectChannelId, discord),
      allowed_mentions: { users: [newMemberId] },
    });
  },
};

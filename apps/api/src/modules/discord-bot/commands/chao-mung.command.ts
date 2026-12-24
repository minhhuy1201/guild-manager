import {
  BotChannelPurpose,
  GrantableCommand,
  GuildRole,
} from '@guild/shared/enums';
import type { GuildDiscordConfig, GuildId } from '@guild/shared/schemas';

import { guildsMarkedBy } from '../../auth/auth.public';
import type { ResolvedActor } from '../actor-resolver';
import { botTargetReply } from '../bot-target-reply';
import { requireChannel } from '../discord-config';
import { COMMAND_OPTION_TYPE } from '../discord.constants';
import { commandOptionValue, resolvedMember } from '../interaction.schema';
import { invalidOptionReply } from '../invalid-option-reply';
import { ephemeralText, publicMessage } from '../reply';
import { requireCommand } from '../require-command';
import type { CommandDeps, CommandReply, SlashCommand } from './command.types';

/** Option names, used both when registering and when reading the invocation. */
const MEMBER_OPTION = 'nguoi';
const SECT_OPTION = 'luu-phai';

const NOT_IN_SERVER =
  'Người này không còn trong server. Chọn một người đang ở trong server.';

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
 * The Guild whose channels the welcome links. For an Admin: the Guild in the profile of the person
 * welcomed, else the one Guild role they hold, else the Admin's own. Anyone else always welcomes
 * into their own.
 *
 * @param deps - The services the command may use
 * @param caller - The resolved caller
 * @param newMemberId - Discord ID of the member being welcomed
 * @param roleIds - Server roles that member holds
 * @returns The Guild to read the channels of
 */
async function welcomingGuild(
  deps: CommandDeps,
  caller: ResolvedActor,
  newMemberId: string,
  roleIds: readonly string[],
): Promise<GuildId> {
  if (caller.actor.role !== GuildRole.ADMIN) return caller.guildId;

  const profile = await deps.characters.findByDiscordId(newMemberId);
  if (profile) return profile.guildId;

  // Most newcomers have no Character yet.
  const held = guildsMarkedBy(roleIds, await deps.channels.roleMarks());
  const [only] = held;

  return held.length === 1 && only ? only.id : caller.guildId;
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

    // Two guard clauses rather than a loop: a loop narrows neither value.
    if (!newMemberId) {
      return invalidOptionReply(interaction, MEMBER_OPTION);
    }

    if (!sectChannelId) {
      return invalidOptionReply(interaction, SECT_OPTION);
    }

    const botReply = botTargetReply(interaction, newMemberId);
    if (botReply) return botReply;

    const member = resolvedMember(interaction, newMemberId);
    if (!member) return ephemeralText(NOT_IN_SERVER);

    const guildId = await welcomingGuild(
      deps,
      check.caller,
      newMemberId,
      member.roles,
    );
    const discord = await deps.channels.config(guildId);

    return publicMessage({
      content: buildWelcome(newMemberId, sectChannelId, discord),
      allowed_mentions: { users: [newMemberId] },
    });
  },
};

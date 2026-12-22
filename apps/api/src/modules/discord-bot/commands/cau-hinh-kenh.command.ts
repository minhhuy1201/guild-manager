import {
  BOT_CHANNEL_PURPOSE_LABEL,
  BOT_CHANNEL_PURPOSES,
  BotChannelPurpose,
  GrantableCommand,
} from '@guild/shared/enums';
import { Logger } from '@nestjs/common';

import { COMMAND_OPTION_TYPE } from '../discord.constants';
import { guildOptionDefinition } from '../guild-option';
import { isDiscordForbidden } from '../discord-rest';
import {
  type ApplicationCommandInteraction,
  commandOptionValue,
} from '../interaction.schema';
import { ephemeralText } from '../reply';
import { requireCommand } from '../require-command';
import type { CommandReply, SlashCommand } from './command.types';

/** Name of the option, used both when registering and when reading the invocation. */
const PURPOSE_OPTION = 'muc-dich';

/**
 * What an admin can pick for `muc-dich`: every purpose, under its shared label. The value is the
 * `BotChannelPurpose` itself.
 */
const PURPOSE_CHOICES = BOT_CHANNEL_PURPOSES.map((purpose) => ({
  name: BOT_CHANNEL_PURPOSE_LABEL[purpose],
  value: purpose,
}));

/**
 * What the bot does in a channel of each purpose, finishing "Channel này đã được đặt làm nơi …" and
 * "Từ giờ …".
 */
const PURPOSE_ROLE: Record<BotChannelPurpose, string> = {
  [BotChannelPurpose.BANG_CHIEN]:
    'bot đăng đội hình bang chiến, nhắc điểm danh, và được tin nhắn đội hình trỏ tới',
  [BotChannelPurpose.BAO_BAN]: 'thông báo đội hình nhắc mọi người báo bận',
  [BotChannelPurpose.NGHICH_THUY_HAN]: 'lời chào /chao-mung chỉ tới',
  [BotChannelPurpose.KHAM_ACC]: 'lời chào /chao-mung nhắc người mới up gear',
  [BotChannelPurpose.GENERAL_NOTI]: 'bot gửi thông báo chung',
  [BotChannelPurpose.ADMIN_ALERT]:
    'bot báo lỗi và danh sách người không nhận được tin nhắn đội hình',
  [BotChannelPurpose.POV]: 'bot đăng POV mới nộp',
};

/**
 * What a purpose posts as proof, and what the admin reads once it is saved. The confirmation is
 * posted into the channel being configured.
 * @param purpose - The purpose picked
 * @param guildName - The Guild the channel is saved for
 * @returns Both sentences
 */
function purposeCopy(
  purpose: BotChannelPurpose,
  guildName: string,
): { confirmation: string; saved: string } {
  const label = BOT_CHANNEL_PURPOSE_LABEL[purpose];

  return {
    confirmation: `✅ Channel này đã được đặt làm kênh "${label}" của ${guildName}: nơi ${PURPOSE_ROLE[purpose]}.`,
    saved: `Đã lưu kênh "${label}" cho ${guildName}. Từ giờ đây là nơi ${PURPOSE_ROLE[purpose]}.`,
  };
}

/** Shown when Discord refuses that confirmation post for lack of permission. */
const CANNOT_POST =
  'Bot không gửi được tin vào channel này. Kiểm tra bot có thấy channel và có quyền ' +
  'Send Messages không, rồi chạy lại lệnh.';

/**
 * Shown when the confirmation post failed for any other reason.
 *
 * Separate from `CANNOT_POST` because telling an admin to check a permission that is already correct
 * sends them looking for a fault that is not theirs. Deliberately says nothing about *why*: this
 * branch covers a 500, a 429 and a network failure alike, so any more specific wording would be
 * wrong for two of the three. What both messages share is the part that matters: nothing was saved.
 */
const CANNOT_REACH =
  'Discord đang gặp sự cố nên chưa lưu gì cả. Thử lại lệnh sau ít phút.';

const logger = new Logger('cau-hinh-kenh');

/**
 * Purpose the admin picked.
 * @param interaction - The command invocation
 * @returns The purpose to configure
 * @throws Error when the value is missing or none of the choices - the registered definition and
 *   this build disagree, and the fix is `pnpm --filter api discord:register`
 */
function purposeOf(
  interaction: ApplicationCommandInteraction,
): BotChannelPurpose {
  const value = commandOptionValue(interaction, PURPOSE_OPTION);
  const choice = PURPOSE_CHOICES.find((candidate) => candidate.value === value);

  if (!choice) {
    throw new Error(
      `Option ${PURPOSE_OPTION} của /cau-hinh-kenh không hợp lệ: ${value} - chạy pnpm --filter api discord:register`,
    );
  }

  return choice.value;
}

/**
 * Point one of the caller's Guild's seven purposes at the channel this command was typed in - an
 * Admin, or a Manager granted this command. The same rows the "Bang hội" settings tab writes.
 *
 * No channel option: the channel is already inside the signed interaction, and asking an admin to
 * enable Developer Mode and copy an id adds three steps and a place to mistype.
 *
 * The confirmation is posted **before** the row is written, and a refusal aborts the whole command.
 * A channel the bot cannot post in is not a configuration; without this check the mistake would
 * surface only when the bot first needs the channel, inside a job nobody is watching, and the cost
 * is an alert or announcement that never arrives.
 */
export const cauHinhKenhCommand: SlashCommand = {
  definition: {
    name: 'cau-hinh-kenh',
    description:
      'Đặt channel này làm một kênh của bang bạn (cần được cấp quyền)',
    options: [
      {
        name: PURPOSE_OPTION,
        description: 'Channel này dùng cho việc gì',
        type: COMMAND_OPTION_TYPE.string,
        required: true,
        choices: PURPOSE_CHOICES,
      },
      guildOptionDefinition,
    ],
  },

  execute: async (interaction, deps): Promise<CommandReply> => {
    const check = await requireCommand(
      interaction,
      deps,
      GrantableCommand.CAU_HINH_KENH,
    );

    if (!check.ok) return check.reply;

    const purpose = purposeOf(interaction);
    const { guildId } = check.caller;
    const { guildName } = await deps.channels.find(guildId, purpose);
    const copy = purposeCopy(purpose, guildName);
    const channelId = interaction.channel_id;

    try {
      await deps.rest.postMessage(channelId, { content: copy.confirmation });
    } catch (error) {
      // Discord's own reason stays in the log; the admin gets the action to take.
      logger.warn(
        `Không gửi được tin xác nhận vào channel ${channelId}`,
        error as Error,
      );

      // Every failure still aborts - see the note above on why nothing is saved until the bot has
      // proved it can post. Only which sentence the admin reads depends on the reason.
      return ephemeralText(
        isDiscordForbidden(error) ? CANNOT_POST : CANNOT_REACH,
      );
    }

    await deps.channels.set(guildId, purpose, channelId);

    return ephemeralText(copy.saved);
  },
};

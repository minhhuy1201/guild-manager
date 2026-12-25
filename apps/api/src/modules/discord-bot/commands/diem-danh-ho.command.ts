import { GrantableCommand } from '@guild/shared/enums';
import { actingGuildOf } from '../acting-guild';
import {
  buildAttendanceBoard,
  withOnBehalfAttendance,
  withPressNote,
} from '../attendance-board';
import { COMMAND_OPTION_TYPE } from '../discord.constants';
import { commandOptionValue } from '../interaction.schema';
import { invalidOptionReply } from '../invalid-option-reply';
import { botTargetReply } from '../bot-target-reply';
import { ephemeralText, publicMessage } from '../reply';
import { requireCommand } from '../require-command';
import type { CommandReply, SlashCommand } from './command.types';

/** Name of the option, used both when registering and when reading the invocation. */
const TARGET_OPTION = 'nguoi';

/** Shown when the person belongs to a different Guild than the one acting. */
const OTHER_GUILD =
  'Người này thuộc bang khác. Bạn chỉ điểm danh hộ được người trong bang mình.';

/**
 * Attendance on behalf of somebody else — an Admin, or a Manager granted this command.
 *
 * The role is checked here rather than left to `AttendanceService`, which only refuses at write
 * time: the board appears before anyone presses anything, and showing a board whose every button
 * is guaranteed to be rejected is worse than saying so. The write rule itself is untouched and runs
 * again on every press.
 */
export const diemDanhHoCommand: SlashCommand = {
  definition: {
    name: 'diem-danh-ho',
    description: 'Điểm danh hộ một thành viên khác (cần được cấp quyền)',
    options: [
      {
        name: TARGET_OPTION,
        description: 'Người cần điểm danh hộ',
        type: COMMAND_OPTION_TYPE.user,
        required: true,
      },
    ],
  },

  execute: async (interaction, deps): Promise<CommandReply> => {
    const check = await requireCommand(
      interaction,
      deps,
      GrantableCommand.DIEM_DANH_HO,
    );

    if (!check.ok) return check.reply;

    const targetDiscordId = commandOptionValue(interaction, TARGET_OPTION);

    if (!targetDiscordId) {
      return invalidOptionReply(interaction, TARGET_OPTION);
    }

    const botReply = botTargetReply(interaction, targetDiscordId);
    if (botReply) return botReply;

    const row = await deps.characters.findByDiscordId(targetDiscordId);

    if (!row) {
      return ephemeralText(
        `<@${targetDiscordId}> chưa được gán nhân vật nào. Gán Discord cho nhân vật trên web: Thiết lập, tab "Thành viên".`,
      );
    }

    const guildId = await actingGuildOf(check.caller, () =>
      Promise.resolve(row),
    );

    // Refuse now rather than show a board whose every button the service would answer as missing.
    if (row.guildId !== guildId) {
      return ephemeralText(OTHER_GUILD);
    }

    const board = await buildAttendanceBoard(
      {
        characterId: row.id,
        characterName: row.name,
        discordId: row.discordId,
      },
      withOnBehalfAttendance(
        check.caller.actor,
        check.caller.character?.id,
        row.id,
      ),
      guildId,
      deps,
    );

    // Public, unlike every other reply the bot sends: an ephemeral message reaches one viewer, and
    // the whole point here is that the person being marked — mentioned in the heading, so they are
    // notified — sees it too. The channel can press the buttons as well, so the board says who they
    // are for; anyone else is refused privately by `handleAttendanceButton`.
    return publicMessage(withPressNote(board, row.discordId));
  },
};

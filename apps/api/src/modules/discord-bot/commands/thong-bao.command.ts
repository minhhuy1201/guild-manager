import { GrantableCommand } from '@guild/shared/enums';
import { buildAnnouncement } from '../announcement';
import { requireRole } from '../discord-config';
import { guildOptionDefinition } from '../guild-option';
import { publicMessage } from '../reply';
import { requireCommand } from '../require-command';
import type { CommandReply, SlashCommand } from './command.types';

/**
 * Post this week's schedule of the caller's Guild, pinging that Guild's role - an Admin, or a
 * Manager granted this command. A Guild not linked to Discord yet gets a refusal naming it.
 *
 * It never runs on its own. There is no scheduler behind it and none is planned: the announcement
 * carries a mention that pings every member, and who gets pinged when is a decision an admin makes,
 * not a cron expression.
 *
 * The role is checked here rather than left to a service, because the reply *is* the effect - by
 * the time anything downstream could refuse, the message would already be in the channel.
 */
export const thongBaoCommand: SlashCommand = {
  definition: {
    name: 'thong-bao',
    description: 'Đăng lịch đánh tuần này cho cả bang (cần được cấp quyền)',
    options: [guildOptionDefinition],
  },

  execute: async (interaction, deps): Promise<CommandReply> => {
    const check = await requireCommand(
      interaction,
      deps,
      GrantableCommand.THONG_BAO,
    );

    if (!check.ok) return check.reply;

    const { guildId } = check.caller;
    const [sessions, discord] = await Promise.all([
      deps.battleSessions.listByWeek(guildId),
      deps.channels.config(guildId),
    ]);

    return publicMessage(
      buildAnnouncement(sessions, {
        ...deps.links,
        guildRoleId: requireRole(discord),
        guildId,
      }),
    );
  },
};

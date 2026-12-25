import type { CommandReply } from './commands/command.types';
import type { ApplicationCommandInteraction } from './interaction.schema';
import { ephemeralText } from './reply';

/**
 * Refuse a bot account picked where a person is needed.
 * @param interaction - The command invocation
 * @param userId - The USER option value
 * @returns The private refusal, or null when the account is a person
 */
export function botTargetReply(
  interaction: ApplicationCommandInteraction,
  userId: string,
): CommandReply | null {
  if (!interaction.data.resolved?.users?.[userId]?.bot) return null;

  return ephemeralText(`<@${userId}> là bot. Chọn một thành viên.`);
}

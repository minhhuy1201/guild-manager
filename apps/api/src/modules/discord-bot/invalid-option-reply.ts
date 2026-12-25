import { Logger } from '@nestjs/common';

import type { CommandReply } from './commands/command.types';
import type { ApplicationCommandInteraction } from './interaction.schema';
import { ephemeralText } from './reply';

const logger = new Logger('discord-option');

/**
 * Refuse a command whose option is missing or holds a value the bot does not know. Discord enforces
 * `required` and `choices`, so this means the registered definition and this build disagree: the
 * log tells the operator, the caller is told only what they can do.
 * @param interaction - The command invocation
 * @param option - Name of the option as registered
 * @returns The private refusal
 */
export function invalidOptionReply(
  interaction: ApplicationCommandInteraction,
  option: string,
): CommandReply {
  const { name, options } = interaction.data;

  logger.warn(
    `Option ${option} của /${name} thiếu hoặc không hợp lệ: ${JSON.stringify(options ?? [])} - chạy pnpm --filter api discord:register`,
  );

  return ephemeralText(
    `Thiếu hoặc sai mục "${option}" của /${name}. Tải lại Discord (Ctrl+R) rồi gõ lại lệnh; vẫn lỗi thì báo Admin.`,
  );
}

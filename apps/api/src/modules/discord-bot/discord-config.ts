import { ConflictException } from '@nestjs/common';
import {
  BOT_CHANNEL_PURPOSE_LABEL,
  type BotChannelPurpose,
} from '@guild/shared/enums';
import type { GuildDiscordConfig } from '@guild/shared/schemas';

/** Where to fix a missing channel or role. Named once so every refusal points at the same place. */
const WHERE_TO_FIX = 'ADMIN chọn trong /thiet-lap, tab "Bang hội".';

/**
 * The sentence for a Guild with no channel picked for a purpose.
 * @param guildName - The Guild's display name
 * @param purpose - The missing channel
 * @returns The Vietnamese refusal
 */
export function missingChannelMessage(
  guildName: string,
  purpose: BotChannelPurpose,
): string {
  return `${guildName} chưa chọn kênh "${BOT_CHANNEL_PURPOSE_LABEL[purpose]}". ${WHERE_TO_FIX}`;
}

/**
 * The sentence for a Guild with no Discord role picked.
 * @param guildName - The Guild's display name
 * @returns The Vietnamese refusal
 */
export function missingRoleMessage(guildName: string): string {
  return `${guildName} chưa nối Discord: chưa chọn role bang để ping. ${WHERE_TO_FIX}`;
}

/**
 * The channel a Guild's configuration holds for a purpose.
 * @param config - One Guild's configuration
 * @param purpose - What the channel is for
 * @returns The Discord channel id
 * @throws ConflictException naming the Guild and the channel when none is picked
 */
export function requireChannel(
  config: GuildDiscordConfig,
  purpose: BotChannelPurpose,
): string {
  const channelId = config.channels[purpose];
  if (!channelId) {
    throw new ConflictException(
      missingChannelMessage(config.guildName, purpose),
    );
  }

  return channelId;
}

/**
 * The role a Guild's configuration pings.
 * @param config - One Guild's configuration
 * @returns The Discord role id
 * @throws ConflictException naming the Guild when it is not linked to Discord
 */
export function requireRole(config: GuildDiscordConfig): string {
  if (!config.roleId) {
    throw new ConflictException(missingRoleMessage(config.guildName));
  }

  return config.roleId;
}

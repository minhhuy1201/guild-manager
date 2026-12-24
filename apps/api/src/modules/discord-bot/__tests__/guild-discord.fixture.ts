import { BotChannelPurpose, GuildClass } from '@guild/shared/enums';
import type { GuildDiscordConfig } from '@guild/shared/schemas';

import type { GuildsService } from '../../guilds/guilds.public';
import { BotChannelService } from '../bot-channel.service';

/** The role id the fixture's Guild pings. */
export const GUILD_ROLE_ID = '999888777666555444';

/**
 * One Guild's Discord configuration with only the given channels picked and no class channel.
 * @param channels - The picked channels; every other purpose is null
 * @param roleId - The Guild's role; null = not linked to Discord
 * @returns The configuration of "Mèo Mập Giang Hồ"
 */
export function guildDiscordConfig(
  channels: Partial<Record<BotChannelPurpose, string>>,
  roleId: string | null = GUILD_ROLE_ID,
): GuildDiscordConfig {
  return {
    guildId: 'giang-ho',
    guildName: 'Mèo Mập Giang Hồ',
    roleId,
    channels: Object.fromEntries(
      Object.values(BotChannelPurpose).map((purpose) => [
        purpose,
        channels[purpose] ?? null,
      ]),
    ) as GuildDiscordConfig['channels'],
    classChannels: Object.fromEntries(
      Object.values(GuildClass).map((guildClass) => [guildClass, null]),
    ) as GuildDiscordConfig['classChannels'],
  };
}

/**
 * The real `BotChannelService` over a fake `GuildsService` holding one configuration, so a spec
 * sees the real refusals.
 * @param config - What every Guild's configuration reads as
 * @param classOfRole - The class roles; none configured by default
 * @returns The service and the fake's mocks
 */
export function channelsOver(
  config: GuildDiscordConfig,
  classOfRole: ReadonlyMap<string, GuildClass> = new Map(),
) {
  const discordConfig = jest.fn().mockResolvedValue(config);
  const roleMarks = jest.fn().mockResolvedValue([
    { id: 'giang-ho', discordRoleId: 'role-giang-ho' },
    { id: 'lon-ton', discordRoleId: 'role-lon-ton' },
  ]);
  const channels = new BotChannelService({
    discordConfig,
    roleMarks,
    classOfRole: jest.fn().mockResolvedValue(classOfRole),
  } as unknown as GuildsService);

  return { channels, discordConfig };
}

/** Every channel picked, with readable ids. */
export const FULL_CONFIG = guildDiscordConfig({
  BANG_CHIEN: 'channel-bang-chien',
  BAO_BAN: 'channel-bao-ban',
  NGHICH_THUY_HAN: 'channel-nghich-thuy-han',
  KHAM_ACC: 'channel-kham-acc',
  GENERAL_NOTI: 'channel-general',
  ADMIN_ALERT: 'channel-admin',
  POV: 'channel-pov',
});

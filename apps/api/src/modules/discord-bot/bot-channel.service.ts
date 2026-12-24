import { Injectable } from '@nestjs/common';
import type { BotChannelPurpose } from '@guild/shared/enums';
import type { GuildDiscordConfig, GuildId } from '@guild/shared/schemas';

import { GuildsService } from '../guilds/guilds.public';
import { requireChannel } from './discord-config';

/**
 * The bot's view of a Guild's Discord configuration: which channel a message goes to and which role
 * it pings. Reads and writes through `GuildsService`, the configuration's one owner.
 */
@Injectable()
export class BotChannelService {
  constructor(private readonly guilds: GuildsService) {}

  /**
   * The channel a Guild picked for a purpose, when missing is a normal state the caller handles
   * itself (the admin alert, the POV post).
   * @param guildId - The Guild
   * @param purpose - What the channel is for
   * @returns The Discord channel id, null when nothing is picked, and the Guild's name
   */
  async find(
    guildId: GuildId,
    purpose: BotChannelPurpose,
  ): Promise<{ channelId: string | null; guildName: string }> {
    const config = await this.guilds.discordConfig(guildId);

    return { channelId: config.channels[purpose], guildName: config.guildName };
  }

  /**
   * The channel a Guild picked for a purpose, for a message that cannot go out without it.
   * @param guildId - The Guild
   * @param purpose - What the channel is for
   * @returns The Discord channel id
   * @throws ConflictException naming the Guild and the channel when none is picked
   */
  async channelFor(
    guildId: GuildId,
    purpose: BotChannelPurpose,
  ): Promise<string> {
    return requireChannel(await this.guilds.discordConfig(guildId), purpose);
  }

  /**
   * A Guild's whole configuration, for a message that needs several channels or the role: one read
   * instead of one per value. Pass it to `requireChannel` and `requireRole`.
   * @param guildId - The Guild
   * @returns Its configuration
   */
  config(guildId: GuildId): Promise<GuildDiscordConfig> {
    return this.guilds.discordConfig(guildId);
  }

  /**
   * The role that marks each Guild's members, for telling which Guild a newcomer's roles put them in.
   * @returns Every Guild; `discordRoleId` is null while a Guild is not linked to Discord
   */
  roleMarks(): Promise<{ id: GuildId; discordRoleId: string | null }[]> {
    return this.guilds.roleMarks();
  }

  /**
   * Point a purpose of a Guild at a channel, replacing whatever was there.
   * @param guildId - The Guild
   * @param purpose - What the channel is for
   * @param channelId - Discord channel id
   * @returns A promise resolving once the row is written
   */
  set(
    guildId: GuildId,
    purpose: BotChannelPurpose,
    channelId: string,
  ): Promise<void> {
    return this.guilds.setChannel(guildId, purpose, channelId);
  }
}

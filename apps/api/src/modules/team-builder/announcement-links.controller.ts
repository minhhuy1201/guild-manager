import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BotChannelPurpose, Capability } from '@guild/shared/enums';
import {
  guildAnnouncementLinksSchema,
  type GuildAnnouncementLinks,
  type GuildId,
} from '@guild/shared/schemas';

import {
  CapabilityGuard,
  CurrentGuild,
  JwtAuthGuard,
  RequireCapability,
} from '../../common';
import { verifyResponse } from '../../config';
import { GuildsService } from '../guilds/guilds.public';

/**
 * The ids the team builder's manual announcement mentions. Its own controller and not
 * `GET /guilds/discord`, which demands a Guild Leader: whoever lays out the teams has to read these
 * two ids without being able to read the rest of the Guild's configuration.
 */
@ApiTags('team-builder')
@Controller('team-builder')
@UseGuards(JwtAuthGuard, CapabilityGuard)
@RequireCapability(Capability.TEAM_BUILDER)
export class AnnouncementLinksController {
  constructor(private readonly guilds: GuildsService) {}

  /**
   * The active Guild's role and "Báo bận" channel.
   * @param guildId - The active Guild
   * @returns Both ids; null where the Guild has not picked one
   */
  @Get('announcement-links')
  @ApiOperation({ summary: 'Role bang và kênh Báo bận cho thông báo thủ công' })
  async getLinks(
    @CurrentGuild() guildId: GuildId,
  ): Promise<GuildAnnouncementLinks> {
    const config = await this.guilds.discordConfig(guildId);

    return verifyResponse(guildAnnouncementLinksSchema, {
      guildRoleId: config.roleId,
      baoBanChannelId: config.channels[BotChannelPurpose.BAO_BAN],
    } satisfies GuildAnnouncementLinks);
  }
}

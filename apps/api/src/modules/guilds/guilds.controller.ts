import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  ClassRoles,
  DiscordServerOptions,
  GuildDiscordConfig,
  GuildId,
} from '@guild/shared/schemas';

import {
  AuditFederation,
  CapabilityGuard,
  CurrentGuild,
  JwtAuthGuard,
  RequireAdmin,
  RequireGuildLeader,
} from '../../common';
import {
  ClassRolesDto,
  UpdateGuildDiscordConfigDto,
} from './dto/guild-discord.dto';
import { GuildsService } from './guilds.service';

/**
 * The Discord configuration of the "Bang hội" settings tab. An Admin and a Guild Leader set the
 * active Guild's role, channels and class channels; a Guild Leader's active Guild is always their own.
 * The class roles stay Admin only: they are one setting for the whole Federation.
 */
@ApiTags('guilds')
@Controller('guilds')
@UseGuards(JwtAuthGuard, CapabilityGuard)
@RequireGuildLeader()
export class GuildsController {
  constructor(private readonly guilds: GuildsService) {}

  /**
   * The active Guild's Discord role, channels and class channels.
   * @param guildId - The active Guild
   * @returns Its configuration
   */
  @Get('discord')
  @ApiOperation({ summary: 'Role và kênh Discord của bang' })
  discordConfig(@CurrentGuild() guildId: GuildId): Promise<GuildDiscordConfig> {
    return this.guilds.discordConfig(guildId);
  }

  /**
   * Replace the active Guild's Discord role, channels and class channels.
   * @param guildId - The active Guild
   * @param body - The role, every channel and every class channel
   * @returns The configuration as saved
   */
  @Put('discord')
  @ApiOperation({ summary: 'Lưu role và kênh Discord của bang' })
  updateDiscordConfig(
    @CurrentGuild() guildId: GuildId,
    @Body() body: UpdateGuildDiscordConfigDto,
  ): Promise<GuildDiscordConfig> {
    return this.guilds.updateDiscordConfig(guildId, body);
  }

  /**
   * The roles and channels of the Discord server, for the dropdowns.
   * @returns The server's lists, read live with the bot token
   */
  @Get('discord/server')
  @ApiOperation({ summary: 'Danh sách role và kênh của server Discord' })
  serverOptions(): Promise<DiscordServerOptions> {
    return this.guilds.serverOptions();
  }

  /**
   * The role of each class, for the whole Federation.
   * @returns Every class with its role
   */
  @Get('class-roles')
  @RequireAdmin()
  @ApiOperation({ summary: 'Role phái của cả liên đoàn' })
  classRoles(): Promise<ClassRoles> {
    return this.guilds.classRoles();
  }

  /**
   * Replace the class roles.
   * @param body - Every class with its role
   * @returns The class roles as saved
   */
  @Put('class-roles')
  @RequireAdmin()
  @AuditFederation()
  @ApiOperation({ summary: 'Lưu role phái của cả liên đoàn' })
  setClassRoles(@Body() body: ClassRolesDto): Promise<ClassRoles> {
    return this.guilds.setClassRoles(body);
  }
}

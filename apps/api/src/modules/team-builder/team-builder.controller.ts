import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Capability } from '@guild/shared/enums';
import type {
  FormationWeek,
  GuildId,
  SessionFormation,
  TeamSettingsState,
} from '@guild/shared/schemas';

import {
  CapabilityGuard,
  CurrentGuild,
  JwtAuthGuard,
  WeekStartQueryDto,
  RequireCapability,
} from '../../common';
import { SaveFormationDto } from './dto/save-formation.dto';
import { SaveTeamSettingsDto } from './dto/save-team-settings.dto';
import { TeamBuilderService } from './team-builder.service';

@ApiTags('team-builder')
@Controller('team-builder')
@UseGuards(JwtAuthGuard, CapabilityGuard)
@RequireCapability(Capability.TEAM_BUILDER)
export class TeamBuilderController {
  constructor(private readonly teamBuilder: TeamBuilderService) {}

  /**
   * Weeks that still hold formation data.
   * @param guildId - The active Guild
   * @returns Weeks, newest first
   */
  @Get('weeks')
  @ApiOperation({ summary: 'Các tuần còn dữ liệu đội hình' })
  getWeeks(@CurrentGuild() guildId: GuildId): Promise<FormationWeek[]> {
    return this.teamBuilder.getWeeks(guildId);
  }

  /**
   * Sessions of one week with their saved formations.
   * @param guildId - The active Guild
   * @param query - `weekStart`: ISO marker of the week; omitted = the open week
   * @returns Sessions ordered by battle time
   */
  @Get('formations')
  @ApiOperation({ summary: 'Đội hình của các trận trong một tuần' })
  getFormations(
    @CurrentGuild() guildId: GuildId,
    @Query() query: WeekStartQueryDto,
  ): Promise<SessionFormation[]> {
    return this.teamBuilder.getFormations(guildId, query.weekStart);
  }

  /**
   * Overwrite the whole day's formation (1 or 2 matches), notes included.
   * @param guildId - The active Guild
   * @param sessionId - Id of the battle day to save
   * @param body - matches: each match's formation and notes, in order; version: the one the draft
   *   was based on
   * @returns The battle day with the formation just written (412 when the version is stale)
   */
  @Put('formations/:sessionId')
  @ApiOperation({ summary: 'Lưu đội hình cả ngày (tối đa 2 trận)' })
  saveFormation(
    @CurrentGuild() guildId: GuildId,
    @Param('sessionId') sessionId: string,
    @Body() body: SaveFormationDto,
  ): Promise<SessionFormation> {
    return this.teamBuilder.saveFormation(guildId, sessionId, body);
  }

  /**
   * The team names, colours and icons shown on the grid's column headers - one bundle per Guild,
   * not per battle day.
   * @param guildId - The active Guild
   * @returns Team number (as a decimal string) → name / colour / icon, plus the version
   */
  @Get('team-settings')
  @ApiOperation({
    summary: 'Tên, màu và biểu tượng các đội trên lưới đội hình',
  })
  getTeamSettings(
    @CurrentGuild() guildId: GuildId,
  ): Promise<TeamSettingsState> {
    return this.teamBuilder.getTeamSettings(guildId);
  }

  /**
   * Overwrite the active Guild's whole team settings bundle.
   * @param guildId - The active Guild
   * @param body - names / colors / icons: team number → value, a team left out loses it; version: the one
   *   the draft was based on
   * @returns The bundle just written (412 when the version is stale)
   */
  @Put('team-settings')
  @ApiOperation({ summary: 'Lưu tên, màu và biểu tượng các đội' })
  saveTeamSettings(
    @CurrentGuild() guildId: GuildId,
    @Body() body: SaveTeamSettingsDto,
  ): Promise<TeamSettingsState> {
    return this.teamBuilder.saveTeamSettings(guildId, body);
  }
}

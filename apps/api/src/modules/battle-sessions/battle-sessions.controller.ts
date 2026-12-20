import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Capability } from '@guild/shared/enums';
import type { BattleSession, GuildId, Week } from '@guild/shared/schemas';

import {
  CapabilityGuard,
  CurrentGuild,
  JwtAuthGuard,
  WeekStartQueryDto,
  RequireCapability,
} from '../../common';
import { BattleSessionsService } from './battle-sessions.service';
import {
  CreateBattleSessionDto,
  UpdateBattleSessionDto,
} from './dto/battle-session.dto';

/**
 * The battle schedule — reading needs only a session, writing needs an admin, so the auth guard sits
 * at controller level and `CapabilityGuard` is attached to each write route. Every route acts on the
 * active Guild's schedule; a day of another Guild answers 404.
 */
@ApiTags('battle-sessions')
@ApiBearerAuth()
@Controller('battle-sessions')
@UseGuards(JwtAuthGuard)
export class BattleSessionsController {
  constructor(private readonly battleSessions: BattleSessionsService) {}

  /**
   * The weeks an admin may schedule.
   * @returns The open week and the next one
   */
  @Get('weeks')
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.SCHEDULE)
  @ApiOperation({ summary: 'Tuần đang mở và tuần kế tiếp' })
  getWeeks(): Week[] {
    return this.battleSessions.getEditableWeeks();
  }

  /**
   * The open attendance week — every signed-in user reads it to render the attendance screen.
   * @returns The week attendance is currently open for
   */
  @Get('current-week')
  @ApiOperation({ summary: 'Tuần điểm danh đang mở' })
  getCurrentWeek(): Week {
    return this.battleSessions.getCurrentWeek();
  }

  /**
   * Sessions of one week.
   * @param guildId - The active Guild
   * @param query - `weekStart`: ISO marker of the week; omitted = the open week
   * @returns Sessions ordered by battle time
   */
  @Get()
  @ApiOperation({ summary: 'Các trận đánh của một tuần' })
  list(
    @CurrentGuild() guildId: GuildId,
    @Query() query: WeekStartQueryDto,
  ): Promise<BattleSession[]> {
    return this.battleSessions.listByWeek(guildId, query.weekStart);
  }

  /**
   * Add a scrim.
   * @param guildId - The active Guild
   * @param body - Battle time, deadline and opponent guild name
   * @returns The created session
   */
  @Post()
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.SCHEDULE)
  @ApiOperation({ summary: 'Thêm một trận scrim' })
  create(
    @CurrentGuild() guildId: GuildId,
    @Body() body: CreateBattleSessionDto,
  ): Promise<BattleSession> {
    return this.battleSessions.create(guildId, body);
  }

  /**
   * Edit a session.
   * @param guildId - The active Guild
   * @param id - Id of the session to edit
   * @param body - Fields to change
   * @returns The updated session
   */
  @Patch(':id')
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.SCHEDULE)
  @ApiOperation({ summary: 'Sửa một trận' })
  update(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @Body() body: UpdateBattleSessionDto,
  ): Promise<BattleSession> {
    return this.battleSessions.update(guildId, id, body);
  }

  /**
   * Reopen a day whose attendance an announcement closed.
   * @param guildId - The active Guild
   * @param id - Id of the session to reopen
   * @returns The session, attendance open again
   */
  @Post(':id/reopen-attendance')
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.SCHEDULE)
  @ApiOperation({ summary: 'Mở lại điểm danh của một ngày đã gửi đội hình' })
  reopenAttendance(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
  ): Promise<BattleSession> {
    return this.battleSessions.reopenAttendance(guildId, id);
  }

  /**
   * Delete a scrim along with all its attendance and formations.
   * @param guildId - The active Guild
   * @param id - Id of the session to delete
   * @returns A promise resolving once it is deleted
   */
  @Delete(':id')
  @HttpCode(204)
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.SCHEDULE)
  @ApiOperation({ summary: 'Xoá một trận scrim' })
  remove(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
  ): Promise<void> {
    return this.battleSessions.remove(guildId, id);
  }
}

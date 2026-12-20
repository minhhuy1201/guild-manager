import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AttendanceRecord,
  AttendanceSummary,
  Character,
  GuildId,
} from '@guild/shared/schemas';

import {
  AuditSelfService,
  CurrentGuild,
  CurrentUser,
  JwtAuthGuard,
  WeekStartQueryDto,
  characterIdOf,
  type RequestActor,
} from '../../common';
import { AttendanceService } from './attendance.service';
import { MarkAttendanceDto } from './dto/mark-attendance.dto';

/**
 * Attendance - every route needs a session: attendance is guild-wide information, readable by any
 * signed-in member, so there is no anonymous path left. Only the write route branches on the role.
 * Every route acts on the active Guild: its members and its battle days only.
 */
@ApiTags('attendance')
@ApiBearerAuth()
@Controller('attendance')
@UseGuards(JwtAuthGuard)
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  /**
   * Characters for the attendance screen - the whole Guild, for every signed-in caller.
   * @param guildId - The active Guild
   * @returns The character list
   */
  @Get('characters')
  @ApiOperation({ summary: 'Danh sách nhân vật trong bang' })
  getCharacters(@CurrentGuild() guildId: GuildId): Promise<Character[]> {
    return this.attendance.getCharacters(guildId);
  }

  /**
   * Attendance entries of one week - the whole Guild's, for every signed-in caller.
   * @param guildId - The active Guild
   * @param query - Optional `weekStart`; omitted means the open week
   * @returns The attendance records
   */
  @Get('records')
  @ApiOperation({ summary: 'Lượt điểm danh của một tuần' })
  getRecords(
    @CurrentGuild() guildId: GuildId,
    @Query() query: WeekStartQueryDto,
  ): Promise<AttendanceRecord[]> {
    return this.attendance.getRecords(guildId, query.weekStart);
  }

  /**
   * Yes/no tallies per session in one week.
   * @param guildId - The active Guild
   * @param query - Optional `weekStart`; omitted means the open week
   * @returns Tallies per session
   */
  @Get('summary')
  @ApiOperation({ summary: 'Số người đã điểm danh mỗi trận trong một tuần' })
  getSummary(
    @CurrentGuild() guildId: GuildId,
    @Query() query: WeekStartQueryDto,
  ): Promise<AttendanceSummary[]> {
    return this.attendance.getSummary(guildId, query.weekStart);
  }

  /**
   * Record attendance for a character in a session.
   * Members may only mark their own character and only before the deadline; admins are
   * exempt from both.
   * @param guildId - The active Guild, which the character and the day must both belong to
   * @param body - characterId, sessionId and status
   * @param user - JWT payload attached by JwtAuthGuard
   * @returns The written record
   */
  @Post()
  @AuditSelfService(characterIdOf)
  @ApiOperation({ summary: 'Điểm danh cho một nhân vật ở một trận' })
  mark(
    @CurrentGuild() guildId: GuildId,
    @Body() body: MarkAttendanceDto,
    @CurrentUser() user: RequestActor,
  ): Promise<AttendanceRecord> {
    return this.attendance.mark(guildId, body, user);
  }
}

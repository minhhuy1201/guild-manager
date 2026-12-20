import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { GuildId, Leave } from '@guild/shared/schemas';

import {
  AuditSelfService,
  CurrentGuild,
  CurrentUser,
  JwtAuthGuard,
  characterIdOf,
  reportedTargetOf,
  type AuditedRequest,
  type RequestActor,
} from '../../common';
import { CreateLeaveDto } from './dto/create-leave.dto';
import { LeaveService } from './leave.service';

/** Leaves - readable by any signed-in member, like attendance itself; the active Guild's only. */
@ApiTags('leaves')
@ApiBearerAuth()
@Controller('leaves')
@UseGuards(JwtAuthGuard)
export class LeaveController {
  constructor(private readonly leaves: LeaveService) {}

  /**
   * Leaves that have not been cancelled or ended.
   * @param guildId - The active Guild
   * @returns Leaves soonest first
   */
  @Get()
  @ApiOperation({ summary: 'Các lần nghỉ phép chưa hủy và chưa kết thúc' })
  list(@CurrentGuild() guildId: GuildId): Promise<Leave[]> {
    return this.leaves.listActive(guildId);
  }

  /**
   * File a leave for a character.
   * @param guildId - The active Guild, which the character must belong to
   * @param body - characterId, date range and optional reason
   * @param user - JWT payload attached by JwtAuthGuard
   * @returns The created leave
   */
  @Post()
  @AuditSelfService(characterIdOf)
  @ApiOperation({ summary: 'Khai nghỉ phép' })
  create(
    @CurrentGuild() guildId: GuildId,
    @Body() body: CreateLeaveDto,
    @CurrentUser() user: RequestActor,
  ): Promise<Leave> {
    return this.leaves.create(guildId, body, user);
  }

  /**
   * Cancel a leave.
   * @param guildId - The active Guild
   * @param id - Leave id
   * @param user - JWT payload attached by JwtAuthGuard
   * @param request - The request; the leave's member is left on it for the audit interceptor
   * @returns The leave, unchanged when it was already cancelled
   */
  @Post(':id/cancel')
  @AuditSelfService(reportedTargetOf)
  @ApiOperation({ summary: 'Hủy một lần nghỉ phép' })
  cancel(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @CurrentUser() user: RequestActor,
    @Req() request: AuditedRequest,
  ): Promise<Leave> {
    return this.leaves.cancel(guildId, id, user, (characterId) => {
      request.auditTargetId = characterId;
    });
  }
}

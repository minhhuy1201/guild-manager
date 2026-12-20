import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { GuildRole } from '@guild/shared/enums';
import type { AuditPage, GuildId } from '@guild/shared/schemas';

import {
  CapabilityGuard,
  CurrentGuild,
  CurrentUser,
  JwtAuthGuard,
  RequireGuildLeader,
  type RequestActor,
} from '../../common';
import { AuditService } from './audit.service';
import { AuditQueryDto } from './dto/audit-query.dto';

/**
 * The "Nhật ký" page's data. An Admin reads every Guild, narrowed by the Guild filter; a Guild
 * Leader reads their own Guild only, whatever filter they send. A Manager reads nothing: no Grant
 * opens it.
 */
@ApiTags('audit')
@Controller('audit')
@UseGuards(JwtAuthGuard, CapabilityGuard)
@RequireGuildLeader()
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  /**
   * One page of the log, newest first.
   * @param guildId - The active Guild, a Guild Leader's own
   * @param actor - The caller
   * @param query - Page, size and filters
   * @returns The page
   */
  @Get()
  @ApiOperation({ summary: 'Nhật ký thao tác' })
  page(
    @CurrentGuild() guildId: GuildId,
    @CurrentUser() actor: RequestActor,
    @Query() query: AuditQueryDto,
  ): Promise<AuditPage> {
    const scope =
      actor.role === GuildRole.ADMIN ? query.guildId || null : guildId;

    return this.audit.page(scope, query);
  }
}

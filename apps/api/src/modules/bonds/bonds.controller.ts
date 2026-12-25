import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Capability } from '@guild/shared/enums';
import type { BondPair, GuildId, OwnBond } from '@guild/shared/schemas';

import {
  AuditSelfService,
  type AuditedRequest,
  CapabilityGuard,
  CurrentGuild,
  CurrentUser,
  JwtAuthGuard,
  paramIdOf,
  RequireCapability,
  type RequestActor,
} from '../../common';
import { BondsService } from './bonds.service';
import { BondChangeDto } from './dto/bond-change.dto';

/**
 * Bonds: each member declares their own, whoever may edit a member's row declares for them, and the
 * team builder reads the active Guild's pairs.
 */
@ApiTags('bonds')
@ApiBearerAuth()
@Controller('bonds')
@UseGuards(JwtAuthGuard)
export class BondsController {
  constructor(private readonly bonds: BondsService) {}

  /**
   * Every Bond of the active Guild, for the team builder.
   * @param guildId - The active Guild
   * @returns The pairs
   */
  @Get()
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.TEAM_BUILDER)
  @ApiOperation({ summary: 'Nhất Tuyến Khiên của bang' })
  listPairs(@CurrentGuild() guildId: GuildId): Promise<BondPair[]> {
    return this.bonds.listPairs(guildId);
  }

  /**
   * The Bonds of a member the caller may edit.
   * @param guildId - The active Guild
   * @param id - Member id
   * @param user - JWT payload attached by JwtAuthGuard
   * @returns The members on the other side, ordered by name
   */
  @Get('members/:id')
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.MEMBERS)
  @ApiOperation({ summary: 'Nhất Tuyến Khiên của một thành viên' })
  listForMember(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @CurrentUser() user: RequestActor,
  ): Promise<OwnBond[]> {
    return this.bonds.listForMember(guildId, id, user);
  }

  /**
   * Save the Bonds of a member the caller may edit. Audited unless that member is the caller. The
   * parameter must stay `id`: the audit log reads the edited member from it.
   * @param guildId - The active Guild
   * @param id - Member id
   * @param body - Who to add and who to remove
   * @param user - JWT payload attached by JwtAuthGuard
   * @param request - The request, which carries the names before and after to the audit log
   * @returns The member's Bonds after the change
   */
  @Patch('members/:id')
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.MEMBERS)
  @AuditSelfService(paramIdOf)
  @ApiOperation({ summary: 'Khai hộ Nhất Tuyến Khiên cho một thành viên' })
  changeForMember(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @Body() body: BondChangeDto,
    @CurrentUser() user: RequestActor,
    @Req() request: AuditedRequest,
  ): Promise<OwnBond[]> {
    return this.bonds.change(guildId, id, body, user, (change) => {
      request.auditChange = change;
    });
  }

  /**
   * The caller's Bonds.
   * @param user - JWT payload attached by JwtAuthGuard
   * @returns The members on the other side, ordered by name
   */
  @Get('me')
  @ApiOperation({ summary: 'Nhất Tuyến Khiên của tôi' })
  listOwn(@CurrentUser() user: RequestActor): Promise<OwnBond[]> {
    return this.bonds.listOwn(user);
  }

  /**
   * Declare a Bond between the caller and another member of their Guild.
   * @param characterId - The other member
   * @param user - JWT payload attached by JwtAuthGuard
   * @returns The caller's Bonds after the change
   */
  @Put('me/:characterId')
  @AuditSelfService()
  @ApiOperation({ summary: 'Khai Nhất Tuyến Khiên của tôi với một thành viên' })
  add(
    @Param('characterId') characterId: string,
    @CurrentUser() user: RequestActor,
  ): Promise<OwnBond[]> {
    return this.bonds.add(user, [characterId]);
  }

  /**
   * Remove the Bond between the caller and another member, whoever declared it.
   * @param characterId - The other member
   * @param user - JWT payload attached by JwtAuthGuard
   * @returns The caller's Bonds after the change
   */
  @Delete('me/:characterId')
  @AuditSelfService()
  @ApiOperation({ summary: 'Gỡ Nhất Tuyến Khiên của tôi với một thành viên' })
  remove(
    @Param('characterId') characterId: string,
    @CurrentUser() user: RequestActor,
  ): Promise<OwnBond[]> {
    return this.bonds.remove(user, [characterId]);
  }
}

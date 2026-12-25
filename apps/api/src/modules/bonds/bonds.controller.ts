import { Controller, Delete, Get, Param, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Capability } from '@guild/shared/enums';
import type { BondPair, GuildId, OwnBond } from '@guild/shared/schemas';

import {
  AuditSelfService,
  CapabilityGuard,
  CurrentGuild,
  CurrentUser,
  JwtAuthGuard,
  RequireCapability,
  type RequestActor,
} from '../../common';
import { BondsService } from './bonds.service';

/**
 * Bonds: each member declares their own (nobody does it for somebody else), and the team builder reads
 * the active Guild's pairs.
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

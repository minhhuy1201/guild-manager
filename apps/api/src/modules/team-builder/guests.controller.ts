import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Capability } from '@guild/shared/enums';
import type { Guest, GuildId } from '@guild/shared/schemas';

import {
  CapabilityGuard,
  CurrentGuild,
  JwtAuthGuard,
  RequireCapability,
} from '../../common';
import { CreateGuestDto } from './dto/create-guest.dto';
import { UpdateGuestDto } from './dto/update-guest.dto';
import { GuestsService } from './guests.service';

/** The active Guild's Guest list, behind the same Capability as the rest of the team builder. */
@ApiTags('team-builder')
@Controller('team-builder/guests')
@UseGuards(JwtAuthGuard, CapabilityGuard)
@RequireCapability(Capability.TEAM_BUILDER)
export class GuestsController {
  constructor(private readonly guests: GuestsService) {}

  /**
   * Every Guest of the active Guild.
   * @param guildId - The active Guild
   * @returns Guests ordered by name
   */
  @Get()
  @ApiOperation({ summary: 'Danh sách khách của bang' })
  list(@CurrentGuild() guildId: GuildId): Promise<Guest[]> {
    return this.guests.list(guildId);
  }

  /**
   * Add a Guest to the active Guild's list.
   * @param guildId - The active Guild
   * @param body - Name and class
   * @returns The created Guest (409 when the name is taken or the list is full)
   */
  @Post()
  @ApiOperation({ summary: 'Thêm khách' })
  create(
    @CurrentGuild() guildId: GuildId,
    @Body() body: CreateGuestDto,
  ): Promise<Guest> {
    return this.guests.create(guildId, body);
  }

  /**
   * Rename a Guest, change their class, or both.
   * @param guildId - The active Guild
   * @param id - Guest id
   * @param body - The fields to change
   * @returns The Guest after the change (404 for another Guild's Guest, 409 when the name is taken)
   */
  @Patch(':id')
  @ApiOperation({ summary: 'Sửa khách' })
  update(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @Body() body: UpdateGuestDto,
  ): Promise<Guest> {
    return this.guests.update(guildId, id, body);
  }

  /**
   * Delete a Guest from the active Guild's list.
   * @param guildId - The active Guild
   * @param id - Guest id
   */
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xoá khách' })
  remove(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
  ): Promise<void> {
    return this.guests.remove(guildId, id);
  }
}

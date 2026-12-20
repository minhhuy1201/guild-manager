import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Capability } from '@guild/shared/enums';
import type {
  GuildId,
  TacticDetail,
  TacticInsigniaEntry,
  TacticSummary,
  TacticTokenPreset,
} from '@guild/shared/schemas';

import {
  CapabilityGuard,
  CurrentGuild,
  JwtAuthGuard,
  RequireCapability,
} from '../../common';
import {
  CreateTacticDto,
  CreateTokenPresetDto,
  InsigniaKeyParamDto,
  RenameInsigniaDto,
  SaveTacticStagesDto,
  UpdateTacticDto,
} from './dto/tactic.dto';
import { TacticsService } from './tactics.service';

/**
 * The tactics board. The whole guild reads it, only an admin writes it, so the session guard sits at
 * controller level and `CapabilityGuard` is attached to each write route.
 */
@ApiTags('tactics')
@ApiBearerAuth()
@Controller('tactics')
@UseGuards(JwtAuthGuard)
export class TacticsController {
  constructor(private readonly tactics: TacticsService) {}

  /**
   * Every tactic of the active Guild, newest edit first, without the scene.
   * @param guildId - The active Guild
   * @returns Tactic summaries
   */
  @Get()
  @ApiOperation({ summary: 'Danh sách chiến thuật' })
  list(@CurrentGuild() guildId: GuildId): Promise<TacticSummary[]> {
    return this.tactics.list(guildId);
  }

  /**
   * The seven Insignia, each under its current name.
   * Declared before `:id` so the literal path is not swallowed by the parameter route.
   * @param guildId - The active Guild
   * @returns Insignia in display order
   */
  @Get('insignia')
  @ApiOperation({ summary: 'Danh sách Quân hiệu kèm tên hiện tại' })
  listInsignia(
    @CurrentGuild() guildId: GuildId,
  ): Promise<TacticInsigniaEntry[]> {
    return this.tactics.listInsignia(guildId);
  }

  /**
   * Give an Insignia the active Guild's own name; a name equal to the default restores it.
   * @param guildId - The active Guild
   * @param params - key: which Insignia
   * @param body - label: the new name
   * @returns The Insignia as it now stands
   */
  @Put('insignia/:key')
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.TACTICS)
  @ApiOperation({ summary: 'Đổi tên Quân hiệu' })
  renameInsignia(
    @CurrentGuild() guildId: GuildId,
    @Param() params: InsigniaKeyParamDto,
    @Body() body: RenameInsigniaDto,
  ): Promise<TacticInsigniaEntry> {
    return this.tactics.renameInsignia(guildId, params.key, body.label);
  }

  /**
   * Restore an Insignia's default name. Succeeds when it already wears it.
   * @param guildId - The active Guild
   * @param params - key: which Insignia
   */
  @Delete('insignia/:key')
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.TACTICS)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Khôi phục tên mặc định của Quân hiệu' })
  resetInsignia(
    @CurrentGuild() guildId: GuildId,
    @Param() params: InsigniaKeyParamDto,
  ): Promise<void> {
    return this.tactics.resetInsignia(guildId, params.key);
  }

  /**
   * The active Guild's saved token palette presets.
   * Declared before `:id` so the literal path is not swallowed by the parameter route.
   * @param guildId - The active Guild
   * @returns Presets in display order
   */
  @Get('token-presets')
  @ApiOperation({ summary: 'Danh sách quân cờ tự đặt' })
  listPresets(@CurrentGuild() guildId: GuildId): Promise<TacticTokenPreset[]> {
    return this.tactics.listPresets(guildId);
  }

  /**
   * Add a preset to the active Guild's palette.
   * @param guildId - The active Guild
   * @param body - label and icon key
   * @returns The preset just created
   */
  @Post('token-presets')
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.TACTICS)
  @ApiOperation({ summary: 'Thêm quân cờ' })
  createPreset(
    @CurrentGuild() guildId: GuildId,
    @Body() body: CreateTokenPresetDto,
  ): Promise<TacticTokenPreset> {
    return this.tactics.createPreset(guildId, body);
  }

  /**
   * Delete a preset. Tactics already drawn keep the tokens they captured.
   * @param guildId - The active Guild
   * @param id - Preset id
   */
  @Delete('token-presets/:id')
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.TACTICS)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xoá quân cờ' })
  removePreset(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
  ): Promise<void> {
    return this.tactics.removePreset(guildId, id);
  }

  /**
   * One tactic with its whole scene.
   * @param guildId - The active Guild
   * @param id - Tactic id
   * @returns The tactic
   */
  @Get(':id')
  @ApiOperation({ summary: 'Một chiến thuật kèm toàn bộ bản vẽ' })
  get(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
  ): Promise<TacticDetail> {
    return this.tactics.get(guildId, id);
  }

  /**
   * Create a tactic holding one empty stage, in the active Guild.
   * @param guildId - The active Guild
   * @param body - name, and an optional description
   * @returns The tactic just created
   */
  @Post()
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.TACTICS)
  @ApiOperation({ summary: 'Tạo chiến thuật' })
  create(
    @CurrentGuild() guildId: GuildId,
    @Body() body: CreateTacticDto,
  ): Promise<TacticDetail> {
    return this.tactics.create(guildId, body);
  }

  /**
   * Rename a tactic, or rewrite its description or its notes.
   * @param guildId - The active Guild
   * @param id - Tactic id
   * @param body - The fields to change
   * @returns The updated summary
   */
  @Patch(':id')
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.TACTICS)
  @ApiOperation({ summary: 'Đổi tên, mô tả hoặc ghi chú chiến thuật' })
  update(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @Body() body: UpdateTacticDto,
  ): Promise<TacticSummary> {
    return this.tactics.update(guildId, id, body);
  }

  /**
   * Overwrite the whole scene.
   * @param guildId - The active Guild
   * @param id - Tactic id
   * @param body - scene: the whole document
   * @returns The tactic with the scene just written
   */
  @Put(':id/stages')
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.TACTICS)
  @ApiOperation({ summary: 'Lưu toàn bộ bản vẽ' })
  saveStages(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @Body() body: SaveTacticStagesDto,
  ): Promise<TacticDetail> {
    return this.tactics.saveStages(guildId, id, body.scene);
  }

  /**
   * Delete a tactic.
   * @param guildId - The active Guild
   * @param id - Tactic id
   */
  @Delete(':id')
  @UseGuards(CapabilityGuard)
  @RequireCapability(Capability.TACTICS)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xoá chiến thuật' })
  remove(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
  ): Promise<void> {
    return this.tactics.remove(guildId, id);
  }
}

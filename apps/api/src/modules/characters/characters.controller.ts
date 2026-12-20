import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Capability } from '@guild/shared/enums';
import type { ClassSync, GuildId, GuildMember } from '@guild/shared/schemas';

import {
  CapabilityGuard,
  CurrentGuild,
  CurrentUser,
  JwtAuthGuard,
  RequireCapability,
  RequireGuildLeader,
  type AuditedRequest,
  type JwtPayload,
  type RequestActor,
} from '../../common';
import { CharactersService, type ReportChange } from './characters.service';
import { CreateCharacterDto, UpdateCharacterDto } from './dto/character.dto';

/**
 * A callback that leaves the before and after of a member change on the request, where the audit
 * interceptor reads it.
 * @param request - The request being served
 * @returns The callback
 */
function reportTo(request: AuditedRequest): ReportChange {
  return (change) => {
    request.auditChange = change;
  };
}

/**
 * Member management, so the guard sits at controller level rather than on each route. Deleting a
 * member is the one route no Grant opens: an Admin or a Guild Leader only. Every route acts on the
 * active Guild.
 */
@ApiTags('characters')
@Controller('characters')
@UseGuards(JwtAuthGuard, CapabilityGuard)
@RequireCapability(Capability.MEMBERS)
export class CharactersController {
  constructor(private readonly characters: CharactersService) {}

  /**
   * List the members of the active Guild.
   * @param guildId - The active Guild
   * @returns Members ordered by name
   */
  @Get()
  @ApiOperation({ summary: 'Danh sách thành viên' })
  list(@CurrentGuild() guildId: GuildId): Promise<GuildMember[]> {
    return this.characters.list(guildId);
  }

  /**
   * Whether a member's class is synced from Discord, for the note beside the class picker.
   * @returns Whether class roles are configured
   */
  @Get('class-sync')
  @ApiOperation({ summary: 'Lưu phái có đồng bộ từ Discord không' })
  classSync(): Promise<ClassSync> {
    return this.characters.classSync();
  }

  /**
   * Add a member to the active Guild.
   * @param guildId - The active Guild
   * @param body - Name, class and optionally the Discord ID
   * @returns The created member
   */
  @Post()
  @ApiOperation({ summary: 'Thêm một thành viên' })
  create(
    @CurrentGuild() guildId: GuildId,
    @Body() body: CreateCharacterDto,
    @Req() request: AuditedRequest,
  ): Promise<GuildMember> {
    return this.characters.create(guildId, body, reportTo(request));
  }

  /**
   * Edit a member of the active Guild. The role and the Grants are for an Admin or a Guild Leader to
   * send, the Guild for an Admin.
   * @param guildId - The active Guild
   * @param id - Member id
   * @param body - Fields to change
   * @param actor - JWT payload of the caller
   * @returns The updated member
   */
  @Patch(':id')
  @ApiOperation({ summary: 'Sửa một thành viên' })
  update(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @Body() body: UpdateCharacterDto,
    @CurrentUser() actor: RequestActor,
    @Req() request: AuditedRequest,
  ): Promise<GuildMember> {
    return this.characters.update(guildId, id, body, actor, reportTo(request));
  }

  /**
   * Delete a member of the active Guild along with all their attendance history.
   * Their formation cells are emptied rather than removed, so the notes on them survive.
   * @param guildId - The active Guild
   * @param id - Member id
   * @param actor - JWT payload of the caller
   * @returns A promise resolving once they are deleted
   */
  @Delete(':id')
  @RequireGuildLeader()
  @HttpCode(204)
  @ApiOperation({ summary: 'Xoá một thành viên' })
  remove(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @CurrentUser() actor: JwtPayload,
    @Req() request: AuditedRequest,
  ): Promise<void> {
    return this.characters.remove(guildId, id, actor, reportTo(request));
  }
}

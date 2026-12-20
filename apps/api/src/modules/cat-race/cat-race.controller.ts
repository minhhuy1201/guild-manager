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
  CatRaceDrawResult,
  CatRaceEventDetail,
  CatRaceEventSummary,
  CatRacePrizeTemplate,
  GuildId,
} from '@guild/shared/schemas';

import {
  CapabilityGuard,
  CurrentGuild,
  CurrentUser,
  JwtAuthGuard,
  RequireCapability,
} from '../../common';
import type { JwtPayload } from '../../common/constants/auth.constant';
import { CatRaceService } from './cat-race.service';
import {
  AddCatRacePrizeDto,
  CreateCatRaceEventDto,
  DrawCatRaceRoundDto,
  SetCatRaceEntrantsDto,
  SetCatRaceParticipantsDto,
  UpdateCatRaceEventDto,
  UpdateCatRacePrizeDto,
  VoidCatRaceRoundDto,
} from './dto/cat-race.dto';

/** The cat race screen's API, behind the CAT_RACE capability; every route reads the active Guild's events. */
@ApiTags('cat-races')
@ApiBearerAuth()
@Controller('cat-races')
@UseGuards(JwtAuthGuard, CapabilityGuard)
@RequireCapability(Capability.CAT_RACE)
export class CatRaceController {
  constructor(private readonly catRace: CatRaceService) {}

  /** Events, newest first. */
  @Get()
  @ApiOperation({ summary: 'Danh sách đợt đua' })
  list(@CurrentGuild() guildId: GuildId): Promise<CatRaceEventSummary[]> {
    return this.catRace.list(guildId);
  }

  /** Prizes of the latest event, to prefill the create form. Declared before `:id`. */
  @Get('prefill')
  @ApiOperation({ summary: 'Hạng mục của đợt gần nhất' })
  prefill(@CurrentGuild() guildId: GuildId): Promise<CatRacePrizeTemplate[]> {
    return this.catRace.prefill(guildId);
  }

  /** Create an event. */
  @Post()
  @ApiOperation({ summary: 'Tạo đợt đua' })
  create(
    @CurrentGuild() guildId: GuildId,
    @Body() body: CreateCatRaceEventDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<CatRaceEventDetail> {
    return this.catRace.create(guildId, body, user.sub);
  }

  /** One event with roster, prizes and rounds. */
  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết đợt đua' })
  get(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
  ): Promise<CatRaceEventDetail> {
    return this.catRace.detail(guildId, id);
  }

  /** Rename, or change mode before the first round. */
  @Patch(':id')
  @ApiOperation({ summary: 'Sửa đợt đua' })
  update(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @Body() body: UpdateCatRaceEventDto,
  ): Promise<CatRaceEventDetail> {
    return this.catRace.update(guildId, id, body);
  }

  /** Delete an event with no round. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xoá đợt đua chưa có vòng' })
  remove(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
  ): Promise<void> {
    return this.catRace.remove(guildId, id);
  }

  /** Replace the roster and tickets. */
  @Put(':id/participants')
  @ApiOperation({ summary: 'Đặt lại người tham gia' })
  setParticipants(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @Body() body: SetCatRaceParticipantsDto,
  ): Promise<CatRaceEventDetail> {
    return this.catRace.setParticipants(guildId, id, body);
  }

  /** Add a prize. */
  @Post(':id/prizes')
  @ApiOperation({ summary: 'Thêm hạng mục' })
  addPrize(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @Body() body: AddCatRacePrizeDto,
  ): Promise<CatRaceEventDetail> {
    return this.catRace.addPrize(guildId, id, body);
  }

  /** Edit a prize. */
  @Patch(':id/prizes/:prizeId')
  @ApiOperation({ summary: 'Sửa hạng mục' })
  updatePrize(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @Param('prizeId') prizeId: string,
    @Body() body: UpdateCatRacePrizeDto,
  ): Promise<CatRaceEventDetail> {
    return this.catRace.updatePrize(guildId, id, prizeId, body);
  }

  /** Delete a prize with no round. */
  @Delete(':id/prizes/:prizeId')
  @ApiOperation({ summary: 'Xoá hạng mục chưa có vòng' })
  removePrize(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @Param('prizeId') prizeId: string,
  ): Promise<CatRaceEventDetail> {
    return this.catRace.removePrize(guildId, id, prizeId);
  }

  /** Replace who may win a prize. */
  @Put(':id/prizes/:prizeId/entrants')
  @ApiOperation({ summary: 'Đặt lại danh sách đua của hạng mục' })
  setEntrants(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @Param('prizeId') prizeId: string,
    @Body() body: SetCatRaceEntrantsDto,
  ): Promise<CatRaceEventDetail> {
    return this.catRace.setEntrants(guildId, id, prizeId, body);
  }

  /** Draw one round. */
  @Post(':id/rounds')
  @ApiOperation({ summary: 'Đua một vòng' })
  draw(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @Body() body: DrawCatRaceRoundDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<CatRaceDrawResult> {
    return this.catRace.draw(guildId, id, body, user.sub);
  }

  /** Void a round. */
  @Post(':id/rounds/:roundId/void')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Huỷ một vòng' })
  voidRound(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
    @Param('roundId') roundId: string,
    @Body() body: VoidCatRaceRoundDto,
  ): Promise<CatRaceEventDetail> {
    return this.catRace.voidRound(guildId, id, roundId, body);
  }

  /** End the event. */
  @Post(':id/end')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Kết thúc đợt đua' })
  end(
    @CurrentGuild() guildId: GuildId,
    @Param('id') id: string,
  ): Promise<CatRaceEventDetail> {
    return this.catRace.end(guildId, id);
  }
}

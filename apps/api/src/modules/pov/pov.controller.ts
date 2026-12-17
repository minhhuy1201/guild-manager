import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  PovDayDetail,
  PovDaysPage,
  PovMatchChoice,
  PovMinePage,
  PovOpenResult,
  PovRow,
} from '@guild/shared/schemas';

import { CurrentMember, JwtAuthGuard, MemberGuard } from '../../common';
import { PovDaysQueryDto } from './dto/pov-days-query.dto';
import { PovHiddenDto } from './dto/pov-hidden.dto';
import { PovMineQueryDto } from './dto/pov-mine-query.dto';
import { PovService } from './pov.service';

/**
 * POV browsing and opening for the web. Shares the `/povs` prefix with `PovSubmitController`, which
 * lives in `discord-bot` because it posts to Discord. Every route needs a current member.
 */
@ApiTags('povs')
@ApiBearerAuth()
@Controller('povs')
@UseGuards(JwtAuthGuard, MemberGuard)
export class PovController {
  constructor(private readonly povs: PovService) {}

  /**
   * One page of the started battle days, newest first, with how many current POVs each has.
   * @param member - The caller
   * @param query - The page and its size
   * @returns The page of days
   */
  @Get('days')
  @ApiOperation({ summary: 'Các ngày đánh đã bắt đầu, kèm số POV' })
  days(
    @CurrentMember() member: CurrentMember,
    @Query() query: PovDaysQueryDto,
  ): Promise<PovDaysPage> {
    return this.povs.listDays(member, query);
  }

  /**
   * The recent matches a POV can be submitted for, labelled as `/pov` on Discord shows them. Open to
   * every current member: submitting is not gated by the POV Capability.
   * @returns At most 25 matches, newest first
   */
  @Get('matches')
  @ApiOperation({ summary: 'Các trận gần đây để nộp POV' })
  matches(): Promise<PovMatchChoice[]> {
    return this.povs.recentMatches('');
  }

  /**
   * One battle day's POVs, grouped by match, without links.
   * @param member - The caller
   * @param sessionId - The battle day
   * @returns The day and its POVs
   */
  @Get('days/:sessionId')
  @ApiOperation({ summary: 'POV của một ngày đánh, nhóm theo trận' })
  day(
    @CurrentMember() member: CurrentMember,
    @Param('sessionId') sessionId: string,
  ): Promise<PovDayDetail> {
    return this.povs.listDay(member, sessionId);
  }

  /**
   * One page of the caller's own current POVs across every battle day, newest first.
   * @param member - The caller
   * @param query - The page and its size
   * @returns The page of POVs, without links
   */
  @Get('mine')
  @ApiOperation({ summary: 'POV của tôi, mới nhất ở trên' })
  mine(
    @CurrentMember() member: CurrentMember,
    @Query() query: PovMineQueryDto,
  ): Promise<PovMinePage> {
    return this.povs.listMine(member, query);
  }

  /**
   * Delete the caller's own POV (soft delete).
   * @param member - The caller
   * @param id - The POV
   */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Người nộp xoá POV của mình' })
  remove(
    @CurrentMember() member: CurrentMember,
    @Param('id') id: string,
  ): Promise<void> {
    return this.povs.remove(member, id);
  }

  /**
   * Hide a POV from members or show it again. Needs the POV Capability.
   * @param member - The caller
   * @param id - The POV
   * @param body - Whether the POV should be hidden
   * @returns The POV as the caller now sees it
   */
  @Put(':id/hidden')
  @ApiOperation({ summary: 'Ẩn hoặc hiện lại một POV (cần quyền POV)' })
  setHidden(
    @CurrentMember() member: CurrentMember,
    @Param('id') id: string,
    @Body() body: PovHiddenDto,
  ): Promise<PovRow> {
    return this.povs.setHidden(member, id, body.hidden);
  }

  /**
   * Open a POV: logs one view and returns the link, or says why there is none.
   * @param member - The viewer
   * @param id - The POV
   * @returns The link and player URL, or the POV's state
   */
  @Post(':id/open')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mở một POV và ghi lượt xem' })
  open(
    @CurrentMember() member: CurrentMember,
    @Param('id') id: string,
  ): Promise<PovOpenResult> {
    return this.povs.open(member, id);
  }
}

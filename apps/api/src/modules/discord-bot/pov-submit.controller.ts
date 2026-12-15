import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { PovSubmitOutcome } from '@guild/shared/schemas';

import { CurrentMember, JwtAuthGuard, MemberGuard } from '../../common';
import { SubmitPovDto } from './dto/submit-pov.dto';
import { PovAnnouncerService } from './pov-announcer.service';

/**
 * The web form's "Nộp POV" button. Lives here, not in `pov`, because the post to Discord is this
 * module's - the same split as `CatRaceAnnounceController`. Shares the `/povs` prefix with the
 * `pov` module's own controller.
 */
@ApiTags('povs')
@ApiBearerAuth()
@Controller('povs')
@UseGuards(JwtAuthGuard, MemberGuard)
export class PovSubmitController {
  constructor(private readonly announcer: PovAnnouncerService) {}

  /**
   * Submit a POV and post it to the POV channel.
   * @param member - The submitter
   * @param body - Match and link
   * @returns The saved POV, with whether the Discord post went out
   */
  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Nộp POV và đăng lên kênh Discord' })
  submit(
    @CurrentMember() member: CurrentMember,
    @Body() body: SubmitPovDto,
  ): Promise<PovSubmitOutcome> {
    return this.announcer.submitAndPost(member, body);
  }
}

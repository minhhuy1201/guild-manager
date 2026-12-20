import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BotChannelPurpose } from '@guild/shared/enums';
import type {
  GuildId,
  PovSubmit,
  PovSubmitOutcome,
} from '@guild/shared/schemas';

import type { CurrentMember } from '../../common';
import type { Env } from '../../config';
import { BattleSessionsService } from '../battle-sessions/battle-sessions.public';
import { PovService } from '../pov/pov.public';
import { BotChannelService } from './bot-channel.service';
import { DiscordRestClient } from './discord-rest';
import { buildPovMessage } from './pov-message';

/**
 * Submits a POV and posts it to the POV channel.
 *
 * The one place that joins the two, so `/pov` and the web form cannot drift. The POV is saved
 * first and stays saved whatever Discord says: a missing channel or a refused post is reported in
 * the outcome, never thrown, so the member does not resubmit a link that is already in.
 */
@Injectable()
export class PovAnnouncerService {
  private readonly logger = new Logger(PovAnnouncerService.name);

  constructor(
    private readonly povs: PovService,
    private readonly battleSessions: BattleSessionsService,
    private readonly channels: BotChannelService,
    private readonly rest: DiscordRestClient,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Save a POV, then announce it.
   * @param guildId - The Guild acting, which the battle day must belong to
   * @param member - The submitter
   * @param input - Match and link, already validated
   * @returns The saved POV, and whether and why the message did not go out
   * @throws Whatever `PovService.submit` throws; nothing is posted then
   */
  async submitAndPost(
    guildId: GuildId,
    member: CurrentMember,
    input: PovSubmit,
  ): Promise<PovSubmitOutcome> {
    const pov = await this.povs.submit(guildId, member, input);

    // The POV is saved: everything from here on, the channel lookup included, may fail without
    // losing it.
    let channelId: string | null = null;

    try {
      ({ channelId } = await this.channels.find(
        guildId,
        BotChannelPurpose.POV,
      ));
      if (!channelId) return { posted: false, pov, reason: 'NO_CHANNEL' };

      // Found after the save, which already proved the day exists.
      const session = await this.battleSessions.findById(
        guildId,
        input.sessionId,
      );
      if (!session) throw new Error(`Battle day ${input.sessionId} vanished`);

      await this.rest.postMessage(
        channelId,
        buildPovMessage({
          pov,
          matchLabel: pov.matchLabel,
          isGuildWar: session.isGuildWar,
          webOrigin: this.config.get('WEB_ORIGIN', { infer: true }),
        }),
      );
    } catch (error) {
      // Discord's own reason stays in the log; the member is told only that the post did not go out.
      this.logger.warn(
        `Could not post POV ${pov.id} to channel ${channelId ?? 'unresolved'}`,
        error as Error,
      );

      return { posted: false, pov, reason: 'DISCORD_FAILED' };
    }

    return { posted: true, pov };
  }
}

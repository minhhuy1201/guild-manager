import { ForbiddenException, Injectable } from '@nestjs/common';
import { BotChannelPurpose } from '@guild/shared/enums';
import type { GuildId } from '@guild/shared/schemas';

import { CatRaceService } from '../cat-race/cat-race.public';
import { BotChannelService } from './bot-channel.service';
import { buildCatRaceAnnouncement } from './cat-race-announcement';
import { DiscordRestClient, isDiscordForbidden } from './discord-rest';

/** Shown when Discord refuses the post for lack of permission. */
const MISSING_PERMISSIONS =
  'Bot chưa có quyền đăng bài trong channel thông báo chung. Vào Discord → Edit Channel → ' +
  'Permissions, bật Send Messages cho bot, rồi gửi lại.';

/**
 * Posts an ended cat race's summary to the general notice channel.
 *
 * `discordPostedAt` is written only after Discord accepted the message, so a refused post can be
 * retried and an accepted one cannot be repeated.
 */
@Injectable()
export class CatRaceAnnouncerService {
  constructor(
    private readonly catRace: CatRaceService,
    private readonly channels: BotChannelService,
    private readonly rest: DiscordRestClient,
  ) {}

  /**
   * Post the summary of one event.
   * @param guildId - The Guild the event belongs to
   * @param eventId - Ended event to announce
   * @throws ConflictException when the event is open, already posted, or the Guild has no
   *   "Thông báo chung" channel picked
   * @throws ForbiddenException when the bot may not post in the channel
   * @throws DiscordApiError when Discord rejects the message for any other reason
   */
  async announce(guildId: GuildId, eventId: string): Promise<void> {
    const announcement = await this.catRace.announcement(guildId, eventId);
    const channelId = await this.channels.channelFor(
      guildId,
      BotChannelPurpose.GENERAL_NOTI,
    );

    try {
      await this.rest.postMessage(
        channelId,
        buildCatRaceAnnouncement(announcement),
      );
    } catch (error) {
      if (isDiscordForbidden(error)) {
        throw new ForbiddenException(MISSING_PERMISSIONS);
      }

      throw error;
    }

    await this.catRace.markAnnounced(guildId, eventId);
  }
}

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BotChannelPurpose } from '@guild/shared/enums';
import { announcementResultSchema } from '@guild/shared/schemas';
import type { AnnouncementResult, GuildId } from '@guild/shared/schemas';

import { Clock } from '../../common';
import { verifyResponse } from '../../config';
import { BattleSessionsService } from '../battle-sessions/battle-sessions.public';
import { BotChannelService } from './bot-channel.service';
import { requireChannel, requireRole } from './discord-config';
import { DiscordRestClient, isDiscordForbidden } from './discord-rest';
import { buildFormationAnnouncement } from './formation-announcement';
import { webpFileFromDataUrl } from './webp-file';

/** Shown when the battle the announcement points at no longer exists. */
const SESSION_NOT_FOUND = 'Không tìm thấy trận đánh này.';

/** Shown when the caller sent more line-ups than the day is played over. */
const TOO_MANY_IMAGES =
  'Số ảnh đội hình nhiều hơn số trận của ngày đánh này. Hãy tải lại trang xếp team rồi thử lại.';

/**
 * Shown when Discord refuses the post for lack of permission.
 *
 * Names the two permissions and where to set them, because the person reading it is the admin who
 * can grant them — the same reasoning as `/cau-hinh-kenh`'s refusal.
 */
const MISSING_PERMISSIONS =
  'Bot chưa có quyền đăng bài trong channel bang chiến. Vào Discord → Edit Channel → ' +
  'Permissions, bật Send Messages và Attach Files cho bot, rồi gửi lại.';

/**
 * Posts a day's line-up into the guild's battle channel.
 *
 * Lives in `discord-bot` because everything it touches does — the message shape, the REST client,
 * the channel and role ids. `team-builder` reaches it through `discord-bot.public.ts`, which keeps
 * the dependency one-way: the bot has never needed to know a formation exists.
 */
@Injectable()
export class FormationAnnouncerService {
  constructor(
    private readonly battleSessions: BattleSessionsService,
    private readonly rest: DiscordRestClient,
    private readonly channels: BotChannelService,
    private readonly clock: Clock,
  ) {}

  /**
   * Announce one battle day's line-up.
   *
   * One message carrying every image, never one per match: a half-sent announcement would leave the
   * channel with a line-up nobody can act on and nothing to clean it up with.
   *
   * Announcing also closes the day's attendance: the roster in the message is the one the guild
   * plays with, and a member still free to flip their answer afterwards would silently contradict
   * it. An admin can still record an answer, which is what a genuine last-minute change goes through.
   *
   * @param guildId - The active Guild; a battle day of another Guild reads as missing
   * @param sessionId - Battle day being announced
   * @param images - Line-up images as `data:image/webp;base64,…`, in match order
   * @param note - Announcement note shown under the headline; omitted when there is none
   * @returns How many images were sent
   * @throws NotFoundException when the battle day does not exist
   * @throws BadRequestException when there are more images than the day has matches
   * @throws ConflictException when the Guild has no role, "Bang chiến" or "Báo bận" channel picked;
   *   nothing is posted and attendance stays open
   * @throws ForbiddenException when the bot lacks permission to post in the channel
   * @throws DiscordApiError when Discord rejects the message for any other reason
   */
  async announce(
    guildId: GuildId,
    sessionId: string,
    images: string[],
    note?: string,
  ): Promise<AnnouncementResult> {
    const session = await this.battleSessions.findById(guildId, sessionId);

    if (!session) throw new NotFoundException(SESSION_NOT_FOUND);

    // A ceiling, not an equality — `docs/architecture.md` §5 on `matchCount`: "an upper bound on
    // the number of `FormationMatch` rows, not an instruction — a two-match day may perfectly well
    // be rostered with one formation shared by both". The web app renders exactly that case as
    // "2 trận" rather than "trận 1/1" (`matchPart` in `banner-title.ts`), so an image covering both
    // matches says so on its face.
    //
    // More images than matches is still refused, and that is the half the browser cannot be trusted
    // on: it would put line-ups from two different days in front of the whole guild.
    if (images.length > session.matchCount) {
      throw new BadRequestException(TOO_MANY_IMAGES);
    }

    const discord = await this.channels.config(guildId);
    const payload = buildFormationAnnouncement(
      {
        isGuildWar: session.isGuildWar,
        dateTime: new Date(session.dateTime),
        matchCount: session.matchCount,
        now: this.clock.now(),
        note: note ?? null,
      },
      {
        guildRoleId: requireRole(discord),
        baoBanChannelId: requireChannel(discord, BotChannelPurpose.BAO_BAN),
      },
    );

    try {
      await this.rest.postMessageWithFiles(
        requireChannel(discord, BotChannelPurpose.BANG_CHIEN),
        payload,
        images.map((image, index) =>
          webpFileFromDataUrl(image, `doi-hinh-${index + 1}.webp`),
        ),
      );
    } catch (error) {
      // Only the permission refusal is translated. Every other status is the system's problem, and
      // rethrowing it untouched keeps Discord's own reason and a stack in the log.
      if (isDiscordForbidden(error)) {
        throw new ForbiddenException(MISSING_PERMISSIONS);
      }

      throw error;
    }

    // Only once the message is actually in the channel: closing a day whose announcement failed
    // would lock the guild out of a roster nobody has seen.
    await this.battleSessions.closeAttendance(guildId, sessionId);

    return verifyResponse(announcementResultSchema, {
      imageCount: images.length,
    } satisfies AnnouncementResult);
  }
}

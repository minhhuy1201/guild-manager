import { GUILD_LINK_PARAM } from '@guild/shared/lib';
import type { GuildId } from '@guild/shared/schemas';

import type { ActionRow } from './commands/command.types';
import {
  ANNOUNCEMENT_ATTENDANCE_ID,
  ANNOUNCEMENT_AUTO_ATTEND_ID,
  ANNOUNCEMENT_BOND_ID,
  ANNOUNCEMENT_LEAVE_ID,
} from './custom-id';
import { BUTTON_STYLE, COMPONENT_TYPE } from './discord.constants';

/**
 * Where the link button sends people: the login screen, carrying the attendance page of the posting
 * Guild as its `redirect`.
 *
 * The login screen sends a signed-in member straight on and a signed-out one through Discord first.
 * The page is named rather than the site's root, which forwards to it without the query string; the
 * query names the Guild, so an Admin working in the other one lands on the right board. The path is
 * spelled out here the same way `auth.service.ts` spells out its own; the web app's routes are not
 * something this app imports.
 *
 * @param webOrigin - Origin of the web app
 * @param guildId - Guild whose message carries the button
 * @returns The absolute URL
 */
export function attendanceEntryUrl(
  webOrigin: string,
  guildId: GuildId,
): string {
  const target = `/diem-danh?${new URLSearchParams({ [GUILD_LINK_PARAM]: guildId })}`;

  return `${webOrigin}/dang-nhap?redirect=${encodeURIComponent(target)}`;
}

/**
 * The row of buttons under any message the bot addresses to the whole guild.
 *
 * Shared by the weekly announcement and the attendance reminder rather than built inside each: the
 * two messages make the same offer — answer here, ask for leave, answer for every day at once, go look at the
 * site, or declare a Bond — and two copies of one row drift the first time a label changes.
 *
 * @param webOrigin - Origin of the web app
 * @param guildId - Guild whose message carries the row
 * @returns One action row holding the five buttons, as many as Discord allows in a row
 */
export function buildEntryButtons(
  webOrigin: string,
  guildId: GuildId,
): ActionRow {
  return {
    type: COMPONENT_TYPE.actionRow,
    components: [
      {
        type: COMPONENT_TYPE.button,
        style: BUTTON_STYLE.primary,
        label: '✅ Điểm danh ngay',
        custom_id: ANNOUNCEMENT_ATTENDANCE_ID,
      },
      {
        type: COMPONENT_TYPE.button,
        style: BUTTON_STYLE.secondary,
        label: '🏖️ Xin nghỉ',
        custom_id: ANNOUNCEMENT_LEAVE_ID,
      },
      {
        type: COMPONENT_TYPE.button,
        style: BUTTON_STYLE.secondary,
        label: '🔁 Tự động điểm danh',
        custom_id: ANNOUNCEMENT_AUTO_ATTEND_ID,
      },
      {
        type: COMPONENT_TYPE.button,
        style: BUTTON_STYLE.link,
        label: '🌐 Mở website',
        url: attendanceEntryUrl(webOrigin, guildId),
      },
      {
        type: COMPONENT_TYPE.button,
        style: BUTTON_STYLE.secondary,
        label: '💞 Khai Nhất Tuyến Khiên',
        custom_id: ANNOUNCEMENT_BOND_ID,
      },
    ],
  };
}

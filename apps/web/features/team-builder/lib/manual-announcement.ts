import type { GuildAnnouncementLinks } from "@guild/shared/schemas";
import {
  formationAnnouncementContent,
  type FormationAnnouncementLinks,
} from "@guild/shared/lib";

import type { PreviewSession } from "./discord-preview";

/** What the active Guild's configuration allows the manual announcement to do. */
export type ManualAnnouncementLinks =
  | { kind: "ready"; links: FormationAnnouncementLinks }
  | { kind: "missing"; missing: readonly string[] };

/**
 * Decide whether the announcement text can be generated: a mention with an empty id would paste as
 * plain text and ping nobody, so a Guild missing either id gets no text at all.
 * @param links - The active Guild's role and "Báo bận" channel, null where not picked
 * @returns The ids when both are set, otherwise the names of what is missing
 */
export function resolveManualLinks(
  links: GuildAnnouncementLinks
): ManualAnnouncementLinks {
  const { guildRoleId, baoBanChannelId } = links;

  if (guildRoleId && baoBanChannelId) {
    return { kind: "ready", links: { guildRoleId, baoBanChannelId } };
  }

  return {
    kind: "missing",
    missing: [
      ...(guildRoleId ? [] : ["role bang"]),
      ...(baoBanChannelId ? [] : ["kênh Báo bận"]),
    ],
  };
}

/**
 * The announcement text exactly as the bot would have posted it, for the admin to paste: it pings
 * the Guild's role and links its "Báo bận" channel.
 *
 * @param session - The battle day being announced
 * @param note - The Announcement note, null when there is none
 * @param now - Now, for the "TỐI NAY" phrase
 * @param links - The active Guild's role and channel ids
 * @returns The text to copy
 */
export function manualAnnouncementContent(
  session: PreviewSession,
  note: string | null,
  now: Date,
  links: FormationAnnouncementLinks
): string {
  return formationAnnouncementContent(
    {
      isGuildWar: session.isGuildWar,
      dateTime: new Date(session.dateTime),
      matchCount: session.matchCount,
      now,
      note,
    },
    links
  );
}

/**
 * File name of one line-up image, the same one the bot uploads it under.
 * @param index - Position of the image, 0 for match 1
 * @returns e.g. `doi-hinh-1.webp`
 */
export function manualImageName(index: number): string {
  return `doi-hinh-${index + 1}.webp`;
}

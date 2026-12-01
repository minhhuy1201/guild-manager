import {
  formationAnnouncementContent,
  type FormationAnnouncementLinks,
} from "@guild/shared/lib";

import {
  PREVIEW_IDS,
  PREVIEW_MENTION_LABELS,
  type PreviewSession,
} from "./discord-preview";

/** What the admin posts by hand when the bot could not: the message text and the line-up images. */
export interface ManualAnnouncement {
  /** The announcement text, ready to paste */
  content: string;
  /** One webp data URL per match, in match order */
  images: string[];
}

/**
 * The announcement text exactly as the bot would have posted it, for the admin to paste.
 *
 * With the real ids the pasted message pings the role and links the channel. Without them (a
 * development build missing the variables) the mentions are spelled as their names, which reads
 * right but pings nobody.
 *
 * @param session - The battle day being announced
 * @param note - The Announcement note, null when there is none
 * @param now - Now, for the "TỐI NAY" phrase
 * @param links - The role and channel ids, null when the build has none
 * @returns The text to copy
 */
export function manualAnnouncementContent(
  session: PreviewSession,
  note: string | null,
  now: Date,
  links: FormationAnnouncementLinks | null
): string {
  const input = {
    isGuildWar: session.isGuildWar,
    dateTime: new Date(session.dateTime),
    matchCount: session.matchCount,
    now,
    note,
  };

  if (links) return formationAnnouncementContent(input, links);

  return Object.entries(PREVIEW_MENTION_LABELS).reduce(
    (text, [token, label]) => text.replaceAll(token, label),
    formationAnnouncementContent(input, PREVIEW_IDS)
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

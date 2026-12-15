import { formatVnDayMonth } from './vn-format';

/** A YouTube video id: 11 characters of the URL-safe base64 alphabet. */
const YOUTUBE_ID_PATTERN = /^([A-Za-z0-9_-]{11})$/;

/** Hosts that serve the full YouTube site, after `www.` and `m.` are dropped. */
const YOUTUBE_HOST = 'youtube.com';
const YOUTUBE_SHORT_HOST = 'youtu.be';

/**
 * The host without the `www.` or `m.` prefix, lowercased.
 * @param host - `URL.hostname`
 * @returns The bare host
 */
function bareHost(host: string): string {
  return host.toLowerCase().replace(/^((www|m)\.)/, '');
}

/**
 * The video id a YouTube link points at.
 * @param url - A parsed link
 * @returns The id, or null when the link is not a YouTube video page
 */
function youtubeVideoId(url: URL): string | null {
  const host = bareHost(url.hostname);
  const segments = url.pathname.split('/').filter((segment) => segment !== '');

  if (host === YOUTUBE_SHORT_HOST) return segments[0] ?? null;
  if (host !== YOUTUBE_HOST) return null;
  if (segments.length === 1 && segments[0] === 'watch') return url.searchParams.get('v');
  if (segments.length === 2 && segments[0] === 'shorts') return segments[1];

  return null;
}

/**
 * The embeddable player URL of a YouTube POV link. Shared so the API (which tells the web whether a
 * link is YouTube) and the web (which draws the player) never disagree on what counts.
 * @param link - Any link a member submitted
 * @returns `https://www.youtube.com/embed/<id>` for a `youtube.com/watch`, `youtu.be` or
 *   `youtube.com/shorts` link, null for any other link
 */
export function youtubeEmbedUrl(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    // Not a URL at all: it is simply not a YouTube link. Nothing else in this function throws.
    return null;
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const id = youtubeVideoId(url);
  if (id === null || !YOUTUBE_ID_PATTERN.test(id)) return null;

  return `https://www.youtube.com/embed/${id}`;
}

/** The battle day fields a match label is built from. */
export interface PovMatchDay {
  dateTime: Date;
  isGuildWar: boolean;
  matchCount: number;
}

/**
 * The short label of one match, used by the `/pov` match picker, the POV message in Discord and the
 * web's "POV của tôi" list, so the three read the same.
 * @param day - The battle day
 * @param matchIndex - 1-based match number
 * @returns A label like "GW 13/12 · trận 2", or "GW 13/12" on a one-match day, where "trận 1"
 *   would suggest a second match that never happens
 */
export function formatPovMatchLabel(day: PovMatchDay, matchIndex: number): string {
  const kind = day.isGuildWar ? 'GW' : 'Scrim';
  const dayLabel = `${kind} ${formatVnDayMonth(day.dateTime)}`;

  if (day.matchCount === 1) return dayLabel;

  return `${dayLabel} · trận ${matchIndex}`;
}

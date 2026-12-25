const TIME_ZONE = "Asia/Ho_Chi_Minh";

/** Vietnam has no daylight saving, so a day is always this long. */
const DAY_MS = 24 * 60 * 60 * 1000;

// en-CA writes a date as YYYY-MM-DD.
const dayKeyFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const timeFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * The time of an entry on the Vietnam clock.
 * @param iso - ISO instant
 * @returns The time as HH:mm
 */
export function formatAuditTime(iso: string): string {
  return timeFormat.format(new Date(iso));
}

/**
 * The day headings of a page of entries, grouped on the Vietnam calendar.
 * @param entries - The entries, in time order
 * @param now - The current instant, which decides "Hôm nay" and "Hôm qua"
 * @returns The heading per id of each entry that opens a new day
 */
export function dayHeadings(
  entries: readonly { id: string; at: string }[],
  now: Date
): Map<string, string> {
  const today = dayKeyFormat.format(now);
  const yesterday = dayKeyFormat.format(new Date(now.getTime() - DAY_MS));
  const headings = new Map<string, string>();
  let previous = "";

  for (const entry of entries) {
    const day = dayKeyFormat.format(new Date(entry.at));
    if (day === previous) continue;
    previous = day;

    if (day === today) headings.set(entry.id, "Hôm nay");
    else if (day === yesterday) headings.set(entry.id, "Hôm qua");
    else headings.set(entry.id, day.split("-").reverse().join("/"));
  }

  return headings;
}

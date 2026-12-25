import { shiftVnDate, vnDateKey, vnParts } from "@guild/shared/lib";

import { displayDay } from "@/lib/day-key";

/**
 * The time of an entry on the Vietnam clock.
 * @param iso - ISO instant
 * @returns The time as HH:mm
 */
export function formatAuditTime(iso: string): string {
  const { hour, minute } = vnParts(new Date(iso));

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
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
  const today = vnDateKey(now);
  const yesterday = vnDateKey(shiftVnDate(now, -1, 0, 0));
  const headings = new Map<string, string>();
  let previous = "";

  for (const entry of entries) {
    const day = vnDateKey(new Date(entry.at));
    if (day === previous) continue;
    previous = day;

    if (day === today) headings.set(entry.id, "Hôm nay");
    else if (day === yesterday) headings.set(entry.id, "Hôm qua");
    else headings.set(entry.id, displayDay(day));
  }

  return headings;
}

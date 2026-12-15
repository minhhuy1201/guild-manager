import { GUILD_CLASS_LABEL } from "@guild/shared/enums";
import { formatPovMatchLabel } from "@guild/shared/lib";
import type { PovDaySummary, PovLabel, PovPostFailure, PovRow } from "@guild/shared/schemas";

/** Shown for a POV whose submitter was not placed in that match's line-up. */
export const OUT_OF_ROSTER_LABEL = "Ngoài đội hình";

/** What the badge on a POV says; a visible POV carries none. */
export const POV_LABEL_TEXT: Record<Exclude<PovLabel, "VISIBLE">, string> = {
  HIDDEN: "Admin đã ẩn",
  REPLACED: "Đã bị thay",
  DELETED: "Đã xoá",
};

/** The sentence for a POV saved but not posted to Discord. */
export const POV_NOT_POSTED_TEXT: Record<PovPostFailure, string> = {
  NO_CHANNEL: "Đã lưu POV, nhưng chưa cấu hình kênh POV nên chưa đăng được tin lên Discord.",
  DISCORD_FAILED: "Đã lưu POV, nhưng Discord lỗi nên chưa đăng được tin.",
};

/**
 * Who submitted a POV, shown beside its team chip: "Tên - Class".
 * @param row - The POV
 * @returns The line
 */
export function submitterLine(row: PovRow): string {
  return `${row.submitterName} - ${GUILD_CLASS_LABEL[row.guildClass]}`;
}

/**
 * A POV as plain text, where no chip can be drawn (a dialog sentence, an iframe title):
 * "Tên - Class - Team".
 * @param row - The POV
 * @returns The line
 */
export function povLine(row: PovRow): string {
  return `${submitterLine(row)} - ${row.teamName ?? OUT_OF_ROSTER_LABEL}`;
}

/**
 * The match a POV belongs to in "POV của tôi", shown beside its team chip: "GW 13/12 · trận 2".
 * @param day - The POV's battle day
 * @param row - The POV
 * @returns The label
 */
export function mineMatchLabel(day: PovDaySummary, row: PovRow): string {
  return formatPovMatchLabel({ dateTime: new Date(day.dateTime), isGuildWar: day.isGuildWar }, row.matchIndex);
}

/**
 * The domain of a POV link, shown on the "Mở link" block.
 * @param url - The link as submitted
 * @returns The host name, or the whole link when it does not parse
 */
export function linkHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    // The link was validated when submitted; if it still fails to parse, showing it whole is the honest fallback.
    return url;
  }
}

/**
 * A POV in "POV của tôi" as plain text, for the delete button and dialog: "GW 13/12 · trận 2 - Team".
 * @param day - The POV's battle day
 * @param row - The POV
 * @returns The line
 */
export function mineLine(day: PovDaySummary, row: PovRow): string {
  return `${mineMatchLabel(day, row)} - ${row.teamName ?? OUT_OF_ROSTER_LABEL}`;
}

import type { GuildClass } from '@guild/shared/enums';
import {
  povDayDetailSchema,
  povDaySummarySchema,
  povInsightSchema,
  povOpenResultSchema,
  povRowSchema,
  type PovDayDetail,
  type PovDaySummary,
  type PovInsight,
  type PovInsightLine,
  type PovLabel,
  type PovOpenResult,
  type PovRow,
} from '@guild/shared/schemas';

import { formatPovMatchLabel } from '@guild/shared/lib';

import { verifyResponse } from '../../config';

/** The Pov columns the codec needs, with the battle day its match label is built from. */
export type PovRecord = {
  battleSession: { dateTime: Date; isGuildWar: boolean; matchCount: number };
  id: string;
  battleSessionId: string;
  matchIndex: number;
  submitterId: string | null;
  submitterName: string;
  guildClass: string;
  teamNumber: number | null;
  teamName: string | null;
  submittedAt: Date;
  removedAt: Date | null;
  removedReason: string | null;
  hiddenAt: Date | null;
};

/** The PovView columns an Insight needs. */
export type PovViewRecord = {
  viewerId: string;
  viewerName: string;
  viewedAt: Date;
};

/** The battle day columns a day summary needs. */
export type PovDayRecord = {
  id: string;
  label: string;
  dateTime: Date;
  isGuildWar: boolean;
  opponent: string | null;
  matchCount: number;
};

/**
 * Where a POV stands. Removal wins over hiding: a hidden POV that was then replaced reads as
 * replaced, because it is no longer the submitter's POV for that match at all.
 * @param row - The stored POV
 * @returns The label
 */
export function povLabel(row: PovRecord): PovLabel {
  // The database CHECK keeps removedAt and removedReason set together.
  if (row.removedAt) return row.removedReason as PovLabel;
  if (row.hiddenAt) return 'HIDDEN';

  return 'VISIBLE';
}

/**
 * Build the shape of one POV in a list.
 * @param row - The stored POV
 * @param memberId - The caller's Character id, for `isMine`
 * @returns The contract-shaped row, without the link
 */
function toRowShape(row: PovRecord, memberId: string): PovRow {
  return {
    id: row.id,
    sessionId: row.battleSessionId,
    matchIndex: row.matchIndex,
    matchLabel: formatPovMatchLabel(row.battleSession, row.matchIndex),
    submitterName: row.submitterName,
    // Prisma's enum union holds the shared enum's values (prisma-enum-sync.spec.ts keeps them in step).
    guildClass: row.guildClass as GuildClass,
    teamNumber: row.teamNumber,
    teamName: row.teamName,
    submittedAt: row.submittedAt.toISOString(),
    label: povLabel(row),
    isMine: row.submitterId === memberId,
  };
}

/**
 * Turn a POV row into the object returned to the client.
 * @param row - The stored POV
 * @param memberId - The caller's Character id
 * @returns The contract-shaped row, without the link
 */
export function toPovRow(row: PovRecord, memberId: string): PovRow {
  return verifyResponse(povRowSchema, toRowShape(row, memberId));
}

/**
 * Build one battle day's summary.
 * @param day - The battle day
 * @param povCount - Visible POVs the caller may see on that day
 * @returns The contract-shaped summary
 */
export function toPovDaySummary(
  day: PovDayRecord,
  povCount: number,
): PovDaySummary {
  return verifyResponse(povDaySummarySchema, {
    sessionId: day.id,
    label: day.label,
    dateTime: day.dateTime.toISOString(),
    isGuildWar: day.isGuildWar,
    opponent: day.opponent,
    matchCount: day.matchCount,
    povCount,
  } satisfies PovDaySummary);
}

/**
 * Build one battle day's POVs grouped by match: every match of the day, plus any match number a POV
 * still carries after the day's match count was lowered, so no POV drops out of sight.
 * @param day - The battle day
 * @param rows - The POVs the caller may see, in display order
 * @param memberId - The caller's Character id
 * @returns The contract-shaped detail
 */
export function toPovDayDetail(
  day: PovDayRecord,
  rows: readonly PovRecord[],
  memberId: string,
): PovDayDetail {
  const indexes = new Set(
    Array.from({ length: day.matchCount }, (_unused, index) => index + 1),
  );
  for (const row of rows) indexes.add(row.matchIndex);

  const visibleCount = rows.filter((row) => row.removedAt === null).length;

  return verifyResponse(povDayDetailSchema, {
    day: toPovDaySummary(day, visibleCount),
    matches: [...indexes]
      .sort((left, right) => left - right)
      .map((matchIndex) => ({
        matchIndex,
        povs: rows
          .filter((row) => row.matchIndex === matchIndex)
          .map((row) => toRowShape(row, memberId)),
      })),
  } satisfies PovDayDetail);
}

/**
 * Build a POV's Insight: one line per viewer.
 * @param povId - The POV
 * @param views - Its stored views, latest first, so a viewer's first row is their latest
 * @returns The contract-shaped Insight, latest viewer first
 */
export function toPovInsight(
  povId: string,
  views: readonly PovViewRecord[],
): PovInsight {
  const byViewer = new Map<string, PovInsightLine>();

  for (const view of views) {
    const line = byViewer.get(view.viewerId);

    if (line) {
      byViewer.set(view.viewerId, { ...line, views: line.views + 1 });
      continue;
    }

    byViewer.set(view.viewerId, {
      viewerName: view.viewerName,
      views: 1,
      lastViewedAt: view.viewedAt.toISOString(),
    });
  }

  return verifyResponse(povInsightSchema, {
    povId,
    lines: [...byViewer.values()],
  } satisfies PovInsight);
}

/**
 * Build the result of opening a POV whose link the caller may have.
 * @param row - The stored POV
 * @param url - Its link
 * @param embedUrl - The YouTube player URL, null for any other link
 * @param memberId - The caller's Character id
 * @returns The contract-shaped result
 */
export function toPovOpened(
  row: PovRecord,
  url: string,
  embedUrl: string | null,
  memberId: string,
): PovOpenResult {
  return verifyResponse(povOpenResultSchema, {
    status: 'OK',
    pov: toRowShape(row, memberId),
    url,
    embedUrl,
  } satisfies PovOpenResult);
}

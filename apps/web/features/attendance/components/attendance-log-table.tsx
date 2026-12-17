"use client";

import { useMemo } from "react";

import { DataTable } from "@/components/shared/data-table";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SectionTitle } from "@/components/shared/section-title";
import {
  TableCell,
  TableHead,
  TableRow,
} from "@/components/ui/table";
import { useTablePagination } from "@/hooks/use-table-pagination";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAttendanceBoard } from "../hooks/use-attendance-board";
import {
  useAttendanceRecords,
  useBattleSessions,
  useCharacters,
  useFilteredCharacters,
  useHistoryWeek,
  useSessionFilter,
} from "../hooks/use-attendance";
import { matchesPresenceFilter } from "../lib/presence-filter";
import { useAttendanceFilterStore } from "../store/attendance-filter-store";
import { AbsenceReasonText } from "./absence-reason-text";
import { AttendanceHistoryFilters } from "./attendance-history-filters";
import { AttendanceStatusIcon } from "./attendance-status-icon";
import { CharacterName } from "./character-name";

/**
 * The "Thời gian điểm danh" column is hidden below `md`: on a phone the other three columns fit, and
 * the exact marking time is secondary.
 */
const MARKED_AT_COLUMN = "hidden md:table-cell";

/** Header column count: member, session, status, reason, marked-at. */
const COLUMN_COUNT = 5;

/** Per-column CSS classes, so the skeleton hides the same column as the header. */
const COLUMN_CLASSES = [
  undefined,
  undefined,
  undefined,
  undefined,
  MARKED_AT_COLUMN,
] as const;

/**
 * The attendance history table: who marked what, for which session, yes/no, and when.
 * Reads the week the History screen has selected, and filters it by that screen's filters
 * (search + class + presence + session), newest first. The filters that only this table follows
 * sit in its own header (`AttendanceHistoryFilters`).
 * @returns The history table card
 */
export function AttendanceLogTable() {
  const { weekStart } = useHistoryWeek();
  const { data: records } = useAttendanceRecords(weekStart);
  const { data: characters } = useCharacters();
  const { data: sessions } = useBattleSessions(weekStart);
  const state = useAttendanceBoard(weekStart);
  const presence = useAttendanceFilterStore((s) => s.presence);
  const { selectedSession } = useSessionFilter(weekStart);

  const characterMap = useMemo(
    () => new Map((characters ?? []).map((c) => [c.id, c])),
    [characters]
  );
  const sessionMap = useMemo(
    () => new Map((sessions ?? []).map((s) => [s.id, s])),
    [sessions]
  );

  const filteredCharacters = useFilteredCharacters("history");
  const filteredIds = useMemo(
    () => new Set(filteredCharacters.map((character) => character.id)),
    [filteredCharacters]
  );

  const allRecords = useMemo(() => Object.values(records ?? {}), [records]);

  const rows = useMemo(
    () =>
      allRecords
        .filter(
          (record) =>
            filteredIds.has(record.characterId) &&
            matchesPresenceFilter(presence, record.isPresent) &&
            (selectedSession === null || record.sessionId === selectedSession.id)
        )
        .sort(
          (a, b) =>
            new Date(b.markedAt).getTime() - new Date(a.markedAt).getTime()
        ),
    [allRecords, filteredIds, presence, selectedSession]
  );

  const pagination = useTablePagination({ items: rows, resetKey: rows });

  return (
    <Card>
      <CardHeader className="gap-4">
        <SectionTitle
          count={state.isPending || state.isError ? undefined : rows.length}
        >
          Lịch sử điểm danh
        </SectionTitle>
        <AttendanceHistoryFilters />
      </CardHeader>
      <CardContent>
        <DataTable
          header={
            <TableRow>
              <TableHead>Thành viên</TableHead>
              <TableHead>Ngày đánh</TableHead>
              <TableHead className="text-center">Trạng thái</TableHead>
              <TableHead>Lý do</TableHead>
              <TableHead className={MARKED_AT_COLUMN}>
                Thời gian điểm danh
              </TableHead>
            </TableRow>
          }
          pagination={pagination}
          state={state}
          columns={COLUMN_COUNT}
          columnClassNames={COLUMN_CLASSES}
          emptyMessage={
            allRecords.length === 0
              ? "Chưa có ai điểm danh."
              : "Không có lượt điểm danh phù hợp."
          }
          renderRow={(record) => {
            const character = characterMap.get(record.characterId);
            const session = sessionMap.get(record.sessionId);
            return (
              <TableRow key={`${record.characterId}-${record.sessionId}`}>
                <TableCell>
                  {character ? (
                    <CharacterName character={character} />
                  ) : (
                    <span className="font-medium">—</span>
                  )}
                </TableCell>
                <TableCell>{session?.label ?? "—"}</TableCell>
                <TableCell className="text-center">
                  <AttendanceStatusIcon
                    isPresent={record.isPresent}
                    source={record.source}
                  />
                </TableCell>
                {/* A 255-character sentence would stretch the table, so the cell is capped at two
                    lines and a tap opens the whole reason. */}
                <TableCell className="max-w-56 text-muted-foreground max-sm:max-w-36">
                  {record.reason ? (
                    <AbsenceReasonText reason={record.reason} />
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell
                  className={cn("text-muted-foreground", MARKED_AT_COLUMN)}
                >
                  {formatDateTime(record.markedAt)}
                </TableCell>
              </TableRow>
            );
          }}
          itemLabel="lượt điểm danh"
          pageSizeId="attendance-log-page-size"
        />
      </CardContent>
    </Card>
  );
}

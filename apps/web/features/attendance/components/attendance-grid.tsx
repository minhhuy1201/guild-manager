"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  AttendanceRecord,
  BattleSession,
  Character,
} from "@guild/shared/schemas";

import { CountUp } from "@/components/shared/count-up";
import { DataTable } from "@/components/shared/data-table";
import { SessionLabel } from "@/components/shared/session-label";
import { UnsavedChangesBar } from "@/components/shared/unsaved-changes-bar";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SectionTitle } from "@/components/shared/section-title";
import { Skeleton } from "@/components/ui/skeleton";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { useSessionRecovery } from "@/hooks/use-session-recovery";
import { useTablePagination } from "@/hooks/use-table-pagination";
import { toastSuccess } from "@/components/shared/toast";
import { errorMessageOf } from "@/lib/error-message";
import { cn } from "@/lib/utils";
import { useAttendanceBoard } from "../hooks/use-attendance-board";
import { useBattleClock } from "../hooks/use-battle-clock";
import { useDeadlineRefresh } from "../hooks/use-deadline-refresh";
import {
  useAttendanceRecords,
  useBattleSessions,
  useCharacters,
  useFilteredCharacters,
  useMarkAttendance,
} from "../hooks/use-attendance";
import { countDayTotals, type DayTotals } from "../lib/day-totals";
import { splitFoughtBattles } from "../lib/fought-battles";
import { clickCell, type GridDraft } from "../lib/grid-draft";
import { recordKey } from "../lib/record-key";
import { splitSessionLabel } from "../lib/split-session-label";
import { getSessionSubtitle } from "../lib/session-subtitle";
import { STICKY_NAME_COLUMN } from "../lib/sticky-columns";
import { countUnanswered } from "../lib/unanswered";
import { useAttendanceFilterStore } from "../store/attendance-filter-store";
import { AttendanceFilters } from "./attendance-filters";
import { AttendanceRow } from "./attendance-row";
import { AttendanceStatusIcon } from "./attendance-status-icon";
import { UnansweredIcon } from "./unanswered-icon";

/**
 * Day columns drawn while the week's schedule is still loading. A guess, not a rule —
 * it only has to be a plausible week so the header does not visibly resize when the
 * real sessions land.
 */
const PLACEHOLDER_DAY_COLUMNS = 4;

/** A guild is a few dozen members: one page of the grid should hold all of them. */
const PAGE_SIZE = 50;

/** Mobile hint above the grid. */
const SWIPE_HINT = "Vuốt ngang để xem các ngày đánh khác - cột tên luôn hiện.";

/** Shown when a save fails with something that carries no sentence of its own. */
const SAVE_FALLBACK_ERROR = "Không lưu được điểm danh, thử lại giúp mình.";

/**
 * The name column has a fixed width from `lg`; the day columns split what is left evenly, so one
 * match is one balanced wide column and six stay readable. The minimum keeps a day column legible
 * and makes a long week scroll inside its container on a phone.
 */
const NAME_COLUMN_WIDTH = "lg:w-72 lg:min-w-72";
const DAY_COLUMN = "min-w-36 text-center";

/**
 * The totals row: an opaque tint of `primary` over the card, set apart from the header band above
 * and the striped rows below. Opaque because the pinned name cell inherits it (`bg-inherit`).
 */
const TOTALS_ROW =
  "bg-[color-mix(in_oklch,var(--card),var(--primary)_14%)]! [&_td]:py-3.5";

// Stable stand-ins while a query has no data. A fallback built per render would change the
// filtered list's identity on every render, and the pagination resets its page on that identity.
const EMPTY_SESSIONS: BattleSession[] = [];
const EMPTY_RECORDS: Record<string, AttendanceRecord> = {};
const EMPTY_ROSTER: Character[] = [];
const EMPTY_DRAFT: GridDraft = {};

interface AttendanceGridProps {
  /** The viewer is an admin - they may change any answer, past deadlines included. */
  canManageOthers: boolean;
}

/**
 * The attendance grid: one row per character, one column per battle day, and a totals row under
 * the heads counting the whole guild's answers per day.
 *
 * An admin changes answers by pressing the cells themselves, on as many rows as they like; the
 * changes collect in one draft over the whole grid and go out together from the save bar. A member
 * reads the same grid and answers for their own character in `MemberAttendanceCard`.
 * @param canManageOthers - Whether the viewer may edit the whole guild's attendance
 * @returns The attendance table card
 */
export function AttendanceGrid({ canManageOthers }: AttendanceGridProps) {
  const characters = useFilteredCharacters("attendance");
  const { data: roster } = useCharacters();
  const { data: sessions } = useBattleSessions();
  const { data: records } = useAttendanceRecords();
  const { mutateAsync: mark } = useMarkAttendance();
  const recoverSession = useSessionRecovery();
  const state = useAttendanceBoard();
  const unansweredOnly = useAttendanceFilterStore((s) => s.unansweredOnly);
  const showFought = useAttendanceFilterStore((s) => s.showFought);

  const [draft, setDraft] = useState<GridDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const battleSessions = sessions ?? EMPTY_SESSIONS;
  const recordMap = records ?? EMPTY_RECORDS;
  const changeCount = Object.keys(draft).length;

  // The columns on screen: the battles still to come, plus the fought ones when asked for. The
  // header, the totals row, the rows and the column count all read this one list.
  const now = useBattleClock(battleSessions);
  const { upcoming, fought } = splitFoughtBattles(battleSessions, now);
  const shownSessions = showFought ? battleSessions : upcoming;
  const shownIds = new Set(shownSessions.map((session) => session.id));
  const hiddenChangeCount = Object.values(draft).filter(
    (change) => !shownIds.has(change.sessionId)
  ).length;

  const visibleCharacters = useMemo(
    () =>
      unansweredOnly
        ? characters.filter(
            (character) =>
              countUnanswered(battleSessions, recordMap, character.id) > 0
          )
        : characters,
    [characters, unansweredOnly, battleSessions, recordMap]
  );

  // The whole guild, not the filtered rows: "how many are coming" is asked of the guild.
  const totals = useMemo(
    () =>
      countDayTotals(
        (roster ?? EMPTY_ROSTER).map((character) => character.id),
        battleSessions,
        recordMap
      ),
    [roster, battleSessions, recordMap]
  );

  // Reset to page 1 whenever the rows change, so it cannot get stuck on an empty page. Keyed on
  // who the rows are, not on the array: with "Chưa điểm danh" on, the refetch after every save
  // rebuilds the filtered array even when it holds the same people, and an admin on page 2 would
  // be thrown back to page 1 each time.
  const rowIds = useMemo(
    () => visibleCharacters.map((character) => character.id).join("|"),
    [visibleCharacters]
  );
  const pagination = useTablePagination({
    items: visibleCharacters,
    resetKey: rowIds,
    initialPageSize: PAGE_SIZE,
  });

  // One source for the table's geometry: the header and the body must never disagree
  // about how many columns there are, or the whole width recomputes when data lands.
  const dayColumns = state.isPending
    ? PLACEHOLDER_DAY_COLUMNS
    : shownSessions.length;
  const columns = dayColumns + 1; // name + days

  useDeadlineRefresh(battleSessions);

  // The draft lives in memory, so leaving the page would silently drop it.
  useEffect(() => {
    if (changeCount === 0) return;

    /**
     * Ask the browser to confirm before discarding the unsaved answers.
     * @param event - The beforeunload event
     */
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
    }

    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changeCount]);

  /**
   * Move one cell's answer on, into the draft.
   * @param character - Row of the cell
   * @param session - Column of the cell
   */
  const handleCellClick = (character: Character, session: BattleSession) => {
    const saved = recordMap[recordKey(character.id, session.id)]?.isPresent;
    setDraft((current) =>
      clickCell(
        current,
        { characterId: character.id, sessionId: session.id },
        saved
      )
    );
  };

  /** Throw the whole draft away. */
  const handleReset = () => {
    setDraft(EMPTY_DRAFT);
    setSaveError(null);
  };

  /**
   * Write every changed cell, in parallel - one attendance write per cell, as the API takes them.
   * A partial failure keeps exactly the cells that failed in the draft, so pressing Save again
   * retries them and nothing else, and says why the first one failed.
   * @returns A promise settled once every write has settled
   */
  const handleSave = async () => {
    const changes = Object.values(draft);
    if (changes.length === 0) return;

    setSaving(true);
    setSaveError(null);
    const results = await Promise.allSettled(
      changes.map((change) => mark(change))
    );
    setSaving(false);

    const failed = changes.filter(
      (_, index) => results[index].status === "rejected"
    );
    setDraft(
      Object.fromEntries(
        failed.map((change) => [
          recordKey(change.characterId, change.sessionId),
          change,
        ])
      )
    );

    const firstFailure = results.find(
      (result): result is PromiseRejectedResult => result.status === "rejected"
    );
    if (!firstFailure) {
      toastSuccess(`Đã lưu ${changes.length} thay đổi điểm danh.`);
      return;
    }
    // An expired session is taken care of by a navigation and its own toast.
    if (recoverSession(firstFailure.reason)) return;
    setSaveError(errorMessageOf(firstFailure.reason, SAVE_FALLBACK_ERROR));
  };

  return (
    <Card>
      <CardHeader className="gap-4">
        <SectionTitle>Điểm danh theo ngày đánh</SectionTitle>
        <AttendanceFilters scope="attendance" foughtCount={fought.length} />
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!state.isError && !state.isPending && battleSessions.length > 0 && (
          <p className="-mb-2 text-xs text-muted-foreground md:hidden">
            {SWIPE_HINT}
          </p>
        )}
        <DataTable
          pinned="start"
          header={
            <>
              <TableRow>
                <TableHead className={cn(STICKY_NAME_COLUMN, NAME_COLUMN_WIDTH)}>
                  Thành viên
                </TableHead>
                {state.isPending
                  ? Array.from({ length: dayColumns }, (_, index) => (
                      <TableHead key={index} className={DAY_COLUMN}>
                        <Skeleton className="mx-auto h-5 w-20" />
                      </TableHead>
                    ))
                  : shownSessions.map((session) => {
                      const subtitle = getSessionSubtitle(session);
                      const { when, kind } = splitSessionLabel(session.label);
                      return (
                        <TableHead key={session.id} className={DAY_COLUMN}>
                          <SessionLabel
                            session={{ ...session, label: when }}
                            size="sm"
                          />
                          {kind && (
                            <span className="block text-xs font-normal text-muted-foreground">
                              {kind}
                            </span>
                          )}
                          {subtitle && (
                            <span className="block text-xs font-normal text-muted-foreground">
                              {subtitle}
                            </span>
                          )}
                          {session.isAttendanceClosed && (
                            <span className="block text-xs font-normal text-muted-foreground">
                              Đã khoá
                            </span>
                          )}
                        </TableHead>
                      );
                    })}
              </TableRow>
              {/* `td`, not `th`: the heads are counted as the table's columns, and this row adds
                  none. */}
              <TableRow className={TOTALS_ROW}>
                <TableCell
                  className={cn(
                    STICKY_NAME_COLUMN,
                    NAME_COLUMN_WIDTH,
                    "text-sm font-semibold text-foreground"
                  )}
                >
                  Cả bang
                </TableCell>
                {state.isPending
                  ? Array.from({ length: dayColumns }, (_, index) => (
                      <TableCell key={index}>
                        <Skeleton className="mx-auto h-6 w-24" />
                      </TableCell>
                    ))
                  : shownSessions.map((session) => (
                      <DayTotalsCell
                        key={session.id}
                        session={session}
                        totals={totals[session.id]}
                      />
                    ))}
              </TableRow>
            </>
          }
          pagination={pagination}
          state={state}
          columns={columns}
          emptyMessage="Không tìm thấy thành viên phù hợp."
          renderRow={(character) => (
            <AttendanceRow
              key={character.id}
              character={character}
              sessions={shownSessions}
              recordMap={recordMap}
              canEdit={canManageOthers}
              disabled={saving}
              draft={draft}
              onCellClick={handleCellClick}
            />
          )}
          itemLabel="thành viên"
          pageSizeId="attendance-page-size"
        />
        {changeCount > 0 ? (
          <UnsavedChangesBar
            message={
              hiddenChangeCount > 0
                ? `${changeCount} ô đã đổi (${hiddenChangeCount} ở cột đã ẩn)`
                : `${changeCount} ô đã đổi`
            }
            resetLabel="Huỷ"
            saving={saving}
            errorMessages={saveError ? [saveError] : []}
            onSave={() => void handleSave()}
            onReset={handleReset}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}

interface DayTotalsCellProps {
  /** Battle day of the column */
  session: BattleSession;
  /** Its answers over the whole guild */
  totals: DayTotals;
}

/**
 * One day's count in the totals row: "Có", "Không" and unanswered, with the marks the cells below
 * use. The numbers are read out as one sentence; the icons themselves stay out of it.
 * @param session - Battle day of the column
 * @param totals - Its answers over the whole guild
 * @returns The totals cell
 */
function DayTotalsCell({ session, totals }: DayTotalsCellProps) {
  return (
    <TableCell
      className="text-center"
      aria-label={`${session.label}: ${totals.co} Có, ${totals.khong} Không, ${totals.chuaTraLoi} chưa điểm danh`}
    >
      <div
        aria-hidden
        className="flex items-center justify-center gap-3 text-lg font-semibold tabular-nums"
      >
        <span className="inline-flex items-center gap-1">
          <AttendanceStatusIcon isPresent source="answer" />
          <CountUp value={totals.co} />
        </span>
        <span className="inline-flex items-center gap-1">
          <AttendanceStatusIcon isPresent={false} source="answer" />
          <CountUp value={totals.khong} />
        </span>
        <span className="inline-flex items-center gap-1">
          <UnansweredIcon />
          <CountUp value={totals.chuaTraLoi} />
        </span>
      </div>
    </TableCell>
  );
}

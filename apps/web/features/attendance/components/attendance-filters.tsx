"use client";

import { History, Hourglass } from "lucide-react";

import { RosterFilterBar } from "@/components/shared/roster-filter-bar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  useAttendanceFilterStore,
  type AttendanceFilterScope,
} from "../store/attendance-filter-store";

/** A filter that is on takes the selected surface (frontend.md §6), hover included. */
const PRESSED_CLASS =
  "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground";

interface AttendanceFiltersProps {
  /** The screen using the filters — each screen keeps its own state. */
  scope: AttendanceFilterScope;
  /**
   * Attendance screen only: how many fought battles the grid is hiding. Zero or absent means there
   * is nothing to bring back, so the toggle stays off the screen.
   */
  foughtCount?: number;
  /**
   * Attendance screen only: how many members the "Chưa điểm danh" chip would keep. Absent while the
   * answers are not known, so the chip shows no number.
   */
  unansweredCount?: number;
}

/**
 * The filter bar: search by character name and pick classes.
 * Reads and writes the store slice for `scope`, so two screens never share filter values.
 *
 * The Attendance screen adds two quick filters beside them. "Chưa điểm danh": the question an admin
 * asks the grid most, a day or two before a battle, is who has not answered yet. "Đã đánh": the
 * grid opens on the battles still to come, and this brings the fought ones' columns back.
 *
 * Bare, without a card of its own: it sits in the header of the card of the table it filters, so
 * the page has one block fewer and nobody wonders what the filters act on.
 * @param scope - The screen using the filters
 * @param foughtCount - Fought battles the grid is hiding
 * @param unansweredCount - Members with an open battle unanswered
 * @returns The filter row
 */
export function AttendanceFilters({
  scope,
  foughtCount = 0,
  unansweredCount,
}: AttendanceFiltersProps) {
  const filter = useAttendanceFilterStore((s) => s.filters[scope]);
  const setFilter = useAttendanceFilterStore((s) => s.setFilter);
  const unansweredOnly = useAttendanceFilterStore((s) => s.unansweredOnly);
  const setUnansweredOnly = useAttendanceFilterStore(
    (s) => s.setUnansweredOnly
  );
  const showFought = useAttendanceFilterStore((s) => s.showFought);
  const setShowFought = useAttendanceFilterStore((s) => s.setShowFought);

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
      <RosterFilterBar
        idPrefix={scope}
        value={filter}
        onChange={(next) => setFilter(scope, next)}
        className="flex-1"
      />
      {scope === "attendance" ? (
        // Wraps instead of squeezing: the two labels together are wider than a phone's card.
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="lg"
            aria-pressed={unansweredOnly}
            onClick={() => setUnansweredOnly(!unansweredOnly)}
            className={cn(unansweredOnly && PRESSED_CLASS)}
          >
            <Hourglass />
            Chưa điểm danh
            {unansweredCount === undefined ? null : ` (${unansweredCount})`}
          </Button>
          {foughtCount > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              aria-pressed={showFought}
              onClick={() => setShowFought(!showFought)}
              className={cn(showFought && PRESSED_CLASS)}
            >
              <History />
              Đã đánh ({foughtCount})
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

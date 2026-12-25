"use client";

import { useId } from "react";
import { CalendarCheck, CalendarClock, CalendarDays, CalendarRange } from "lucide-react";

import { ClearableSelectTrigger } from "@/components/shared/clearable-select-trigger";
import { FieldCaption, FieldLabel } from "@/components/shared/field-label";
import { FilterAllIcon } from "@/components/shared/filter-all-icon";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useHistoryWeek, useSessionFilter } from "../hooks/use-attendance";

/** The scope these pickers write; the History screen is the only caller. */
const SCOPE = "history";

/** Sentinel value of the "Tất cả" session row. Not a session id - never stored. */
const ALL_SESSIONS = "all";

/** Icon size in the select, matching the shared "Tất cả" icon. */
const OPTION_ICON = "size-5";

interface WeekButtonProps {
  /** The week as "07/09 - 12/09" */
  label: string;
  /** Whether this is the open week, which the button names as "Tuần này" */
  isCurrent: boolean;
  /** Whether this is the week the page is reading */
  isViewing: boolean;
  /** Called when the user picks this week */
  onSelect: () => void;
}

/**
 * One week button, copied from the settings `WeekSelector` so both pickers look the same. The open
 * week says "Tuần này" in front of its dates: the dates alone do not tell a member which row they
 * can still answer.
 * @param label - The week as a date range
 * @param isCurrent - Whether this is the open week
 * @param isViewing - Whether this is the week the page is reading
 * @param onSelect - Called when the user picks this week
 * @returns The week button
 */
function WeekButton({ label, isCurrent, isViewing, onSelect }: WeekButtonProps) {
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-current={isViewing ? "true" : undefined}
      className={cn(
        "max-sm:justify-start max-sm:px-2",
        isViewing
          ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 hover:text-primary-foreground"
          : "text-muted-foreground hover:bg-foreground/5"
      )}
      onClick={onSelect}
    >
      {isCurrent ? <CalendarCheck /> : <CalendarClock />}
      {isCurrent ? `Tuần này · ${label}` : label}
    </Button>
  );
}

interface SessionOptionProps {
  /** Label of the session, or null for the "Tất cả" row. */
  label: string | null;
  /** Text of the "Tất cả" row; the trigger spells out what is unfiltered. */
  allLabel?: string;
}

/**
 * One session option: a calendar mark plus the session label, or the neutral funnel for "Tất cả".
 * @param label - Session label, null for the "Tất cả" row
 * @param allLabel - Text of the "Tất cả" row
 * @returns The icon and label pair
 */
function SessionOption({ label, allLabel = "Tất cả" }: SessionOptionProps) {
  return (
    <span className="flex items-center gap-2">
      {label === null ? (
        <FilterAllIcon />
      ) : (
        <CalendarDays className={`${OPTION_ICON} text-muted-foreground`} />
      )}
      {label ?? allLabel}
    </span>
  );
}

/**
 * The History screen's page-wide pickers: which week, and which battle day of it. They choose the
 * data the whole page reads, the chart and the table alike, so they stand above both. The filters
 * that only narrow the table's rows (search, class, answer) sit in the table's own header instead,
 * where the chart below them cannot be mistaken for ignoring them.
 * @returns The week and session picker card
 */
export function AttendanceHistoryScope() {
  const {
    options: weeks,
    selected: selectedWeek,
    weekStart,
    setWeekStart,
  } = useHistoryWeek();
  const { sessions, selectedSession, setSessionId } =
    useSessionFilter(weekStart);

  // The open week is the default, so the picker shows it whenever nothing else is chosen.
  const shownWeek = selectedWeek ?? weeks[0] ?? null;
  const weekCaptionId = useId();

  return (
    <Card variant="inset" className="py-3">
      <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
        <div className="flex flex-col gap-1.5">
          <FieldCaption id={weekCaptionId} icon={<CalendarRange />}>
            Tuần
          </FieldCaption>
          <div
            role="group"
            aria-labelledby={weekCaptionId}
            className="flex flex-wrap gap-1 max-sm:w-full max-sm:flex-col rounded-inner border border-border/60 bg-muted/60 p-1"
          >
            {weeks.map((week) => (
              <WeekButton
                key={week.weekStart}
                label={week.label}
                isCurrent={week.isCurrent}
                isViewing={week.weekStart === shownWeek?.weekStart}
                onSelect={() => setWeekStart(week.isCurrent ? null : week.weekStart)}
              />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <FieldLabel htmlFor={`${SCOPE}-session`} icon={<CalendarDays />}>
            Ngày đánh
          </FieldLabel>
          <Select
            value={selectedSession?.id ?? ALL_SESSIONS}
            onValueChange={(next) =>
              setSessionId(next === ALL_SESSIONS ? null : next)
            }
          >
            <ClearableSelectTrigger
              id={`${SCOPE}-session`}
              isActive={selectedSession !== null}
              clearLabel="Xoá lọc ngày đánh"
              onClear={() => setSessionId(null)}
            >
              <SelectValue>
                <SessionOption
                  label={selectedSession?.label ?? null}
                  allLabel="Tất cả ngày đánh"
                />
              </SelectValue>
            </ClearableSelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              <SelectItem value={ALL_SESSIONS}>
                <SessionOption label={null} />
              </SelectItem>
              {sessions.map((session) => (
                <SelectItem key={session.id} value={session.id}>
                  <SessionOption label={session.label} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}

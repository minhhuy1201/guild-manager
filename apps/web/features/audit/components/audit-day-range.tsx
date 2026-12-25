"use client";

import { useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { vi } from "date-fns/locale";
import { shiftVnDate, vnDateKey } from "@guild/shared/lib";

import { FilterClearButton } from "@/components/shared/filter-clear-button";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { displayDay, fromDayKey, toDayKey } from "@/lib/day-key";
import { cn } from "@/lib/utils";

const TRIGGER_ID = "audit-day-range";
const LABEL_ID = `${TRIGGER_ID}-label`;
const VALUE_ID = `${TRIGGER_ID}-value`;

/** Quick ranges ending today; `days` counts today itself. */
const PRESETS = [
  { label: "Hôm nay", days: 1 },
  { label: "7 ngày", days: 7 },
  { label: "30 ngày", days: 30 },
];

/**
 * The range as the button shows it; a link may carry only one end.
 * @param from - First day, empty for no bound
 * @param to - Last day, empty for no bound
 * @returns The button text
 */
function rangeText(from: string, to: string): string {
  if (from && to) {
    if (from === to) return displayDay(from);

    return `${displayDay(from)} - ${displayDay(to)}`;
  }

  if (from) return `Từ ${displayDay(from)}`;

  return to ? `Đến ${displayDay(to)}` : "Mọi ngày";
}

interface AuditDayRangeProps {
  /** First day as `YYYY-MM-DD`, empty for no bound */
  from: string;
  /** Last day as `YYYY-MM-DD`, empty for no bound */
  to: string;
  /** Called once per pick with both ends */
  onChange: (from: string, to: string) => void;
}

/**
 * The days of the log: one button that opens quick ranges and a calendar, up to today in Vietnam.
 *
 * On the calendar the first click is already a one-day range and the second stretches it. A second
 * click before the first starts over rather than ending the range backwards.
 * @param from - The first day, empty for no bound
 * @param to - The last day, empty for no bound
 * @param onChange - Receives both ends
 * @returns The labelled range picker
 */
export function AuditDayRange({ from, to, onChange }: AuditDayRangeProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [pickedStart, setPickedStart] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hasRange = Boolean(from || to);
  const today = vnDateKey(new Date());

  /**
   * Open or close the popover; opening always begins a new pick.
   * @param open - Whether it is now open
   */
  function handleOpenChange(open: boolean) {
    setIsOpen(open);
    setPickedStart(null);
  }

  /**
   * Apply a quick range and close.
   * @param days - Length of the range, today included
   */
  function pickPreset(days: number) {
    const now = new Date();
    onChange(vnDateKey(shiftVnDate(now, 1 - days, 0, 0)), vnDateKey(now));
    handleOpenChange(false);
  }

  /**
   * Apply a clicked day to the range being picked.
   * @param clicked - Date the user clicked
   */
  function handleDayClick(clicked: Date) {
    const day = toDayKey(clicked);

    if (pickedStart === null || day < pickedStart) {
      onChange(day, day);
      setPickedStart(day);
      return;
    }

    onChange(pickedStart, day);
    handleOpenChange(false);
  }

  /** Empty both ends and hand focus back to the button the X just vanished from. */
  function clear() {
    onChange("", "");
    triggerRef.current?.focus();
  }

  return (
    <div className="flex w-full flex-col gap-1.5 sm:w-72">
      <Label id={LABEL_ID} htmlFor={TRIGGER_ID}>Khoảng ngày</Label>
      <div className="relative">
        <Popover open={isOpen} onOpenChange={handleOpenChange}>
          <PopoverTrigger
            ref={triggerRef}
            // The label alone would be the whole name, hiding the chosen range from a screen reader.
            aria-labelledby={`${LABEL_ID} ${VALUE_ID}`}
            render={<Button type="button" variant="outline" size="lg" id={TRIGGER_ID} />}
            className="w-full justify-between px-3.5 font-normal"
          >
            <span id={VALUE_ID} className={cn("truncate", !hasRange && "text-muted-foreground")}>
              {rangeText(from, to)}
            </span>
            <ChevronDown className="size-4" />
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto gap-0 overflow-hidden p-0">
            <div className="grid grid-cols-3 gap-1 border-b border-border p-2">
              {PRESETS.map(({ label, days }) => (
                <Button
                  key={days}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => pickPreset(days)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <Calendar
              mode="range"
              locale={vi}
              className="mx-auto"
              today={fromDayKey(today)}
              defaultMonth={fromDayKey(from || to || today)}
              selected={from ? { from: fromDayKey(from), to: fromDayKey(to || from) } : undefined}
              onDayClick={handleDayClick}
              disabled={{ after: fromDayKey(today) }}
            />
          </PopoverContent>
        </Popover>
        {hasRange && (
          <FilterClearButton label="Xoá khoảng ngày" onClear={clear} className="right-8" />
        )}
      </div>
    </div>
  );
}

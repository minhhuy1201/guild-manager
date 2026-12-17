"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { POV_SEARCH_MAX_LENGTH, type PovDaysQuery } from "@guild/shared/schemas";

import { FilterClearButton } from "@/components/shared/filter-clear-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { PovClearFiltersButton } from "./pov-clear-filters-button";
import { PovKindSelect } from "./pov-kind-select";

/** How long the box must sit still before the search reaches the address. */
const SEARCH_DEBOUNCE_MS = 300;

interface PovDayFiltersProps {
  value: PovDaysQuery;
  onChange: (patch: Partial<PovDaysQuery>) => void;
  onClear: () => void;
  isFiltered: boolean;
}

/**
 * The filter row of "Tất cả": an opponent search, the kind of battle day, "only days with a POV" and
 * "Xoá bộ lọc". The box keeps its own text and writes the address 300ms after the last key, so each
 * key neither refetches nor rewrites the URL; every other control writes at once.
 * @param value - The query now applied
 * @param onChange - Receives the filters to change
 * @param onClear - Clears every filter
 * @param isFiltered - Whether any filter is set
 * @returns The filter row
 */
export function PovDayFilters({ value, onChange, onClear, isFiltered }: PovDayFiltersProps) {
  const [text, setText] = useState(value.q);
  const debounced = useDebouncedValue(text, SEARCH_DEBOUNCE_MS);
  const searchRef = useRef<HTMLInputElement>(null);
  const latest = useRef({ q: value.q, onChange });

  useEffect(() => {
    latest.current = { q: value.q, onChange };
  });

  // Keyed on the pause only: reading `value` here directly would write a stale text back over a
  // clear that landed during the 300ms.
  useEffect(() => {
    const q = debounced.trim();

    if (q !== latest.current.q) latest.current.onChange({ q });
  }, [debounced]);

  // The address changed under the box (Back, a pasted link): show what it holds. Set during render,
  // as React advises for state derived from a prop; the box's own write lands trimmed and is kept.
  const [seenQ, setSeenQ] = useState(value.q);
  if (seenQ !== value.q) {
    setSeenQ(value.q);
    setText((current) => (current.trim() === value.q ? current : value.q));
  }

  /** Empty the keyword now and hand focus back to the box the X just vanished from. */
  function clearSearch() {
    setText("");
    onChange({ q: "" });
    searchRef.current?.focus();
  }

  /** Clear every filter, the text still waiting out its pause included. */
  function clearAll() {
    setText("");
    onClear();
  }

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex w-full flex-col gap-1.5 sm:w-64">
        <Label htmlFor="pov-days-search">Đối thủ</Label>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="pov-days-search"
            ref={searchRef}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={POV_SEARCH_MAX_LENGTH}
            placeholder="Tên bang đối thủ..."
            // Held whether or not the X is there, so the first letter does not reflow the box.
            className="pr-10 pl-9"
          />
          {text.length > 0 && (
            <FilterClearButton label="Xoá từ khoá" onClear={clearSearch} className="right-1.5" />
          )}
        </div>
      </div>
      <div className="flex w-full flex-col gap-1.5 sm:w-56">
        <Label htmlFor="pov-days-kind">Loại buổi</Label>
        <PovKindSelect
          id="pov-days-kind"
          value={value.kind}
          onChange={(kind) => onChange({ kind })}
        />
      </div>
      <div className="flex h-9 items-center gap-2">
        <Switch
          id="pov-days-has-pov"
          checked={value.hasPov}
          onCheckedChange={(hasPov) => onChange({ hasPov })}
        />
        <Label htmlFor="pov-days-has-pov">Chỉ ngày có POV</Label>
      </div>
      <PovClearFiltersButton isFiltered={isFiltered} onClear={clearAll} />
    </div>
  );
}

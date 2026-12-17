"use client";

import type { PovMineQuery } from "@guild/shared/schemas";

import { Label } from "@/components/ui/label";
import { PovClearFiltersButton } from "./pov-clear-filters-button";
import { PovKindSelect } from "./pov-kind-select";

interface PovMineFiltersProps {
  value: PovMineQuery;
  onChange: (patch: Partial<PovMineQuery>) => void;
  onClear: () => void;
  isFiltered: boolean;
}

/**
 * The filter row of "Của tôi": the kind of battle day, and "Xoá bộ lọc".
 * @param value - The query now applied
 * @param onChange - Receives the filters to change
 * @param onClear - Clears every filter
 * @param isFiltered - Whether any filter is set
 * @returns The filter row
 */
export function PovMineFilters({ value, onChange, onClear, isFiltered }: PovMineFiltersProps) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex w-full flex-col gap-1.5 sm:w-56">
        <Label htmlFor="pov-mine-kind">Loại buổi</Label>
        <PovKindSelect
          id="pov-mine-kind"
          value={value.kind}
          onChange={(kind) => onChange({ kind })}
        />
      </div>
      <PovClearFiltersButton isFiltered={isFiltered} onClear={onClear} />
    </div>
  );
}

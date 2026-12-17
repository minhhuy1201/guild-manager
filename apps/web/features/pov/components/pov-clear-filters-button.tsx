"use client";

import { FilterX } from "lucide-react";

import { Button } from "@/components/ui/button";

interface PovClearFiltersButtonProps {
  /** Whether any filter is set. */
  isFiltered: boolean;
  onClear: () => void;
}

/**
 * "Xoá bộ lọc", always rendered and disabled while nothing is set: a button that came and went would
 * shift the row each time the first filter is set.
 * @param isFiltered - Whether there is anything to clear
 * @param onClear - Clears every filter of the tab in one address write
 * @returns The button
 */
export function PovClearFiltersButton({ isFiltered, onClear }: PovClearFiltersButtonProps) {
  return (
    <Button type="button" variant="outline" onClick={onClear} disabled={!isFiltered}>
      <FilterX />
      Xoá bộ lọc
    </Button>
  );
}

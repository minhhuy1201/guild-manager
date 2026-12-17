"use client";

import type { SessionKindFilter } from "@guild/shared/schemas";

import { ClearableSelectTrigger } from "@/components/shared/clearable-select-trigger";
import { FilterAllIcon } from "@/components/shared/filter-all-icon";
import { Select, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";

/** The label of each kind, in the order the picker lists them. */
const KIND_LABEL: Record<SessionKindFilter, string> = {
  all: "Tất cả loại buổi",
  gw: "Bang Chiến",
  scrim: "Scrim",
};

const KIND_OPTIONS = Object.keys(KIND_LABEL) as SessionKindFilter[];

interface PovKindSelectProps {
  /** Id put on the trigger so a `<Label htmlFor>` can point at it. */
  id: string;
  value: SessionKindFilter;
  onChange: (kind: SessionKindFilter) => void;
}

/**
 * The picker narrowing a POV list to Guild Wars or Scrims, with the X that puts it back to every kind.
 * @param id - Id put on the trigger for its label
 * @param value - The kind now filtered
 * @param onChange - Receives the next kind
 * @returns The picker
 */
export function PovKindSelect({ id, value, onChange }: PovKindSelectProps) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as SessionKindFilter)}>
      <ClearableSelectTrigger
        id={id}
        isActive={value !== "all"}
        clearLabel="Xoá lọc loại buổi"
        onClear={() => onChange("all")}
      >
        <SelectValue>{(current: SessionKindFilter) => <KindOption kind={current} />}</SelectValue>
      </ClearableSelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {KIND_OPTIONS.map((kind) => (
          <SelectItem key={kind} value={kind}>
            <KindOption kind={kind} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * One kind as the picker shows it; "Tất cả" carries the shared neutral funnel.
 * @param kind - The kind to render
 * @returns Its label, with the funnel for "all"
 */
function KindOption({ kind }: { kind: SessionKindFilter }) {
  return (
    <span className="flex items-center gap-2">
      {kind === "all" ? <FilterAllIcon /> : null}
      {KIND_LABEL[kind]}
    </span>
  );
}

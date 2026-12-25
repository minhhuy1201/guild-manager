"use client";

import { FilterX } from "lucide-react";
import type { AuditQuery, GuildSummary } from "@guild/shared/schemas";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { AuditDayRange } from "./audit-day-range";
import { AuditGuildSelect } from "./audit-guild-select";
import { AuditTextFilter } from "./audit-text-filter";

interface AuditFiltersProps {
  value: AuditQuery;
  onChange: (patch: Partial<AuditQuery>) => void;
  onClear: () => void;
  isFiltered: boolean;
  /** Every Guild for an Admin, who may filter by it; empty for a Guild Leader, who may not. */
  guilds: readonly GuildSummary[];
}

/**
 * The filter row of the log: doer, action, the range of days, the Guild (Admin only) and
 * "Xoá bộ lọc".
 * @param value - The query now applied
 * @param onChange - Receives the filters to change
 * @param onClear - Clears every filter
 * @param isFiltered - Whether any filter is set
 * @param guilds - The Guilds an Admin may pick; empty hides the picker
 * @returns The filter row
 */
export function AuditFilters({ value, onChange, onClear, isFiltered, guilds }: AuditFiltersProps) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <AuditTextFilter
        id="audit-actor"
        label="Người làm"
        placeholder="Tên hoặc Discord ID..."
        value={value.actor}
        onChange={(actor) => onChange({ actor })}
      />
      <AuditTextFilter
        id="audit-action"
        label="Hành động"
        placeholder="Đường dẫn, lệnh hoặc nút..."
        value={value.action}
        onChange={(action) => onChange({ action })}
      />
      <AuditDayRange
        from={value.from}
        to={value.to}
        onChange={(from, to) => onChange({ from, to })}
      />
      {guilds.length > 0 && (
        <div className="flex w-full flex-col gap-1.5 sm:w-48">
          <Label htmlFor="audit-guild">Bang</Label>
          <AuditGuildSelect
            id="audit-guild"
            guilds={guilds}
            value={value.guildId}
            onChange={(guildId) => onChange({ guildId })}
          />
        </div>
      )}
      <Button type="button" variant="outline" onClick={onClear} disabled={!isFiltered}>
        <FilterX />
        Xoá bộ lọc
      </Button>
    </div>
  );
}

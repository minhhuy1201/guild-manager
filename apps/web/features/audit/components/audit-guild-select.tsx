"use client";

import type { GuildSummary } from "@guild/shared/schemas";

import { ClearableSelectTrigger } from "@/components/shared/clearable-select-trigger";
import { FilterAllIcon } from "@/components/shared/filter-all-icon";
import { Select, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";

/** The picker's value for "every Guild"; the address holds an empty string for it. */
const ALL_GUILDS = "all";

interface AuditGuildSelectProps {
  id: string;
  guilds: readonly GuildSummary[];
  /** The Guild id now filtered, empty for every Guild. */
  value: string;
  onChange: (guildId: string) => void;
}

/**
 * The picker narrowing the log to one Guild, with the X that puts it back to every Guild. Only an
 * Admin is offered it: a Guild Leader's log is their own Guild's.
 * @param id - Id put on the trigger for its label
 * @param guilds - Every Guild
 * @param value - The Guild id now filtered, empty for none
 * @param onChange - Receives the next Guild id, empty for every Guild
 * @returns The picker
 */
export function AuditGuildSelect({ id, guilds, value, onChange }: AuditGuildSelectProps) {
  const nameOf = (guildId: string) =>
    guildId === ALL_GUILDS
      ? "Tất cả bang"
      : (guilds.find((guild) => guild.id === guildId)?.name ?? guildId);

  return (
    <Select
      value={value || ALL_GUILDS}
      onValueChange={(next) => onChange(next === ALL_GUILDS ? "" : (next ?? ""))}
    >
      <ClearableSelectTrigger
        id={id}
        isActive={value !== ""}
        clearLabel="Xoá lọc bang"
        onClear={() => onChange("")}
      >
        <SelectValue>
          {(current: string) => (
            <span className="flex items-center gap-2">
              {current === ALL_GUILDS ? <FilterAllIcon /> : null}
              {nameOf(current)}
            </span>
          )}
        </SelectValue>
      </ClearableSelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        <SelectItem value={ALL_GUILDS}>Tất cả bang</SelectItem>
        {guilds.map((guild) => (
          <SelectItem key={guild.id} value={guild.id}>
            {guild.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

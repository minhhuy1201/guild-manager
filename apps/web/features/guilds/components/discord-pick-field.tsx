"use client";

import type { ReactNode } from "react";

import { FieldLabel } from "@/components/shared/field-label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { PickOption } from "../lib/discord-picks";

/** The dropdown's value for "nothing picked": a Select item cannot carry null. */
const NONE = "none";

interface DiscordPickFieldProps {
  /** Id of the trigger, named by the label */
  id: string;
  /** What is picked here, e.g. "Bang chiến" */
  label: string;
  /** Icon before the label */
  icon: ReactNode;
  /** What the pick is used for, shown under the label */
  hint?: string;
  /** The picked id, null when nothing is picked */
  value: string | null;
  /** The server's roles or channels */
  options: readonly PickOption[];
  /** Pick another id, or null to clear */
  onChange: (next: string | null) => void;
}

/**
 * One role or channel dropdown, filled from the Discord server's own list. "Chưa chọn" clears it.
 * @param props - See `DiscordPickFieldProps`
 * @returns The labelled dropdown
 */
export function DiscordPickField({
  id,
  label,
  icon,
  hint,
  value,
  options,
  onChange,
}: DiscordPickFieldProps) {
  const picked = options.find((option) => option.id === value);
  const hintId = `${id}-hint`;

  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel htmlFor={id} icon={icon}>
        {label}
      </FieldLabel>
      {hint ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      <Select
        value={value ?? NONE}
        onValueChange={(next) =>
          onChange(next === NONE || next === null ? null : String(next))
        }
      >
        {/* `mt-auto`: hints wrap to different heights, the dropdowns of one row still line up. */}
        <SelectTrigger
          id={id}
          aria-describedby={hint ? hintId : undefined}
          className="mt-auto w-full"
        >
          <SelectValue>
            {() =>
              picked ? (
                <span className="truncate">
                  {picked.label}
                  {picked.detail ? (
                    <span className="text-muted-foreground"> · {picked.detail}</span>
                  ) : null}
                </span>
              ) : (
                <span className="text-muted-foreground">Chưa chọn</span>
              )
            }
          </SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectItem value={NONE}>Chưa chọn</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              <span className="flex min-w-0 flex-col">
                <span className="wrap-anywhere">{option.label}</span>
                {option.detail ? (
                  <span className="text-sm text-muted-foreground">{option.detail}</span>
                ) : null}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

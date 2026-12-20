"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";

import { FilterClearButton } from "@/components/shared/filter-clear-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

/** How long the box must sit still before the filter reaches the address. */
const FILTER_DEBOUNCE_MS = 300;

interface AuditTextFilterProps {
  id: string;
  label: string;
  placeholder: string;
  /** The value now in the address. */
  value: string;
  onChange: (value: string) => void;
}

/**
 * A search box whose text reaches the address 300ms after the last key, so each key neither
 * refetches nor rewrites the URL. A change of the address under it (Back, "Xoá bộ lọc", a pasted
 * link) shows in the box.
 * @param id - Id of the input, for its label
 * @param label - The visible label
 * @param placeholder - Hint shown while empty
 * @param value - The value now applied
 * @param onChange - Receives the trimmed text once the pause is over, or at once on clear
 * @returns The labelled box
 */
export function AuditTextFilter({ id, label, placeholder, value, onChange }: AuditTextFilterProps) {
  const [text, setText] = useState(value);
  const debounced = useDebouncedValue(text, FILTER_DEBOUNCE_MS);
  const inputRef = useRef<HTMLInputElement>(null);
  const latest = useRef({ value, onChange });

  useEffect(() => {
    latest.current = { value, onChange };
  });

  // Keyed on the pause only: reading `value` here directly would write stale text back over a clear
  // that landed during the 300ms.
  useEffect(() => {
    const next = debounced.trim();

    if (next !== latest.current.value) latest.current.onChange(next);
  }, [debounced]);

  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText((current) => (current.trim() === value ? current : value));
  }

  /** Empty the box now and hand focus back to it. */
  function clear() {
    setText("");
    onChange("");
    inputRef.current?.focus();
  }

  return (
    <div className="flex w-full flex-col gap-1.5 sm:w-56">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={id}
          ref={inputRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={100}
          placeholder={placeholder}
          className="pr-10 pl-9"
        />
        {text.length > 0 && (
          <FilterClearButton label={`Xoá ${label.toLowerCase()}`} onClear={clear} className="right-1.5" />
        )}
      </div>
    </div>
  );
}

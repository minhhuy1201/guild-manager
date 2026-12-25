"use client";

import { useEffect, useRef, useState } from "react";
import { NumberField } from "@base-ui/react/number-field";
import { Minus, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const MIN_QUANTITY = 1;

interface QuantityFieldProps {
  /** Accessible name of the input, also spelled into the two buttons' names */
  label: string;
  /** Id of the input, for a visible label pointing at it */
  id?: string;
  max: number;
  /** Last valid number the caller holds */
  value: number;
  /** Receives only whole numbers from 1 to `max` */
  onValueChange: (value: number) => void;
  className?: string;
}

/**
 * SHARED PATTERN: a whole-number quantity with a minus and a plus button.
 *
 * The text in the box is this component's own: emptied or out of range, it stays as typed, the
 * caller keeps its last valid number, and native validation stops the form from sending that number.
 * @param label - Accessible name of the input
 * @param id - Id of the input
 * @param max - Largest quantity allowed
 * @param value - Last valid number
 * @param onValueChange - Receives each new valid number
 * @param className - Extra classes on the group
 * @returns The buttons around the input
 */
export function QuantityField({
  label,
  id,
  max,
  value,
  onValueChange,
  className,
}: QuantityFieldProps) {
  const [draft, setDraft] = useState<number | null>(value);
  const [seenValue, setSeenValue] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  if (value !== seenValue) {
    setSeenValue(value);
    setDraft(value);
  }

  const isValid = (next: number | null): next is number =>
    next !== null && Number.isInteger(next) && next >= MIN_QUANTITY && next <= max;
  const error = isValid(draft) ? "" : `Nhập số từ ${MIN_QUANTITY} đến ${max}.`;

  // Set on the visible input: Base UI's own range check sits on a hidden one, whose bubble would
  // open in the corner of the screen.
  useEffect(() => inputRef.current?.setCustomValidity(error), [error]);

  const lowerLabel = label.toLowerCase();

  return (
    <NumberField.Root
      id={id}
      min={MIN_QUANTITY}
      max={max}
      // Typed numbers must not be clamped silently; the buttons still stop at the bounds.
      allowOutOfRange
      required
      value={draft}
      onValueChange={(next) => {
        setDraft(next);
        if (isValid(next)) onValueChange(next);
      }}
      className={cn("min-w-0", className)}
    >
      <NumberField.Group className="flex items-center gap-1">
        <NumberField.Decrement
          aria-label={`Giảm ${lowerLabel}`}
          className="data-disabled:opacity-50"
          render={<Button variant="outline" size="icon-lg" />}
        >
          <Minus />
        </NumberField.Decrement>
        <NumberField.Input
          ref={inputRef}
          aria-label={label}
          aria-roledescription="Ô số"
          // A lone "-" parses to nothing and would leave the old number in place.
          pattern="[0-9]*"
          render={<Input className="px-1 text-center" />}
        />
        <NumberField.Increment
          aria-label={`Tăng ${lowerLabel}`}
          className="data-disabled:opacity-50"
          render={<Button variant="outline" size="icon-lg" />}
        >
          <Plus />
        </NumberField.Increment>
      </NumberField.Group>
    </NumberField.Root>
  );
}

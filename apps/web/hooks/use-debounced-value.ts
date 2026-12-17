"use client";

import { useEffect, useState } from "react";

/**
 * A value that follows `value` only after it has held still for `delayMs`, so a fast typist writes
 * the address once rather than on every key.
 * @param value - The live value
 * @param delayMs - How long it must stay unchanged
 * @returns The value as of the last pause
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);

    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

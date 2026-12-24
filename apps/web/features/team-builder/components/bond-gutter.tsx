"use client";

import type { CSSProperties } from "react";

import { cn } from "@/lib/utils";
import { useBondViewStore } from "../store/bond-view-store";
import { useBondMarks } from "./bond-marks-context";

/**
 * How each of a team's three possible groups is told apart: distance from the cards, the line
 * (solid, double, dotted) and the knot (round, square, diamond).
 */
const LANES: {
  offset: number;
  rail: (width: number) => CSSProperties;
  knot: string;
}[] = [
  {
    offset: 9,
    rail: (width) => ({ width, backgroundColor: "var(--jade)" }),
    knot: "rounded-full bg-jade",
  },
  {
    offset: 2,
    rail: (width) => ({
      width: width + 1.5,
      borderInline: "1px solid var(--jade)",
    }),
    knot: "bg-card",
  },
  {
    offset: 5.5,
    rail: (width) => ({ width, borderLeft: `${width}px dotted var(--jade)` }),
    knot: "rotate-45 bg-jade",
  },
];

/**
 * The team's Bond threads as they pass one slot, drawn in the padding left of the cards: one lane per
 * group, knotted where a member of the group stands.
 * @param slotId - Slot the pieces belong to
 * @returns The thread pieces, or null when Bond marks are off
 */
export function BondGutter({ slotId }: { slotId: string }) {
  const marks = useBondMarks();
  const hoveredId = useBondViewStore((state) => state.hoveredId);
  if (!marks) return null;

  return marks.index
    .lanesOf(slotId, marks.draggingId ?? hoveredId)
    .map(({ lane, hasUp, hasDown, hasKnot, emphasis }) => {
      const { offset, rail, knot } = LANES[lane];
      const style = {
        right: offset,
        ...rail(emphasis === "strong" ? 3 : 2),
      };

      return (
        <span
          key={lane}
          aria-hidden
          data-bond-lane={lane}
          data-emphasis={emphasis}
          className={cn(
            "pointer-events-none absolute inset-y-0 right-full w-3 transition-opacity duration-[var(--duration-fast)]",
            emphasis === "faded" && "opacity-30"
          )}
        >
          {/* 4px past the cell on either side is half the gap between two slots. */}
          {hasUp ? (
            <span className="absolute -top-1 bottom-1/2" style={style} />
          ) : null}
          {hasDown ? (
            <span className="absolute top-1/2 -bottom-1" style={style} />
          ) : null}
          {hasKnot ? (
            <>
              <span
                className="absolute top-1/2 right-0 h-0.5 -translate-y-1/2 bg-jade"
                style={{ width: offset + 1 }}
              />
              <span
                className={cn(
                  "absolute top-1/2 size-2 -translate-y-1/2 border-2 border-jade",
                  knot
                )}
                style={{ right: offset - 3 }}
              />
            </>
          ) : null}
        </span>
      );
    });
}

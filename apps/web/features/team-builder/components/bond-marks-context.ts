"use client";

import { createContext, use } from "react";

import type { BondIndex } from "../lib/bond-index";

/** What a card and a slot need to draw their Bond marks. */
export interface BondMarks {
  index: BondIndex;
  /** Member whose card is on the mouse, null between drags; outranks the hovered card */
  draggingId: string | null;
  /** A bonded member's name */
  nameOf: (id: string) => string;
  /** Where they are in the open match: the team, "chưa xếp" or "không tham gia ngày này" */
  placeOf: (id: string) => string;
}

/**
 * Null is off, which is also the default: whatever renders cards without providing marks, the Discord
 * image first of all, shows none.
 */
export const BondMarksContext = createContext<BondMarks | null>(null);

/**
 * The Bond marks of the surrounding screen.
 * @returns The marks, or null when they are off
 */
export function useBondMarks(): BondMarks | null {
  return use(BondMarksContext);
}

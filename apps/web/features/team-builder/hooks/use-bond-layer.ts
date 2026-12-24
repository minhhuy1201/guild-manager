"use client";

import { useMemo } from "react";
import type { TeamNames } from "@guild/shared/schemas";

import { useBondPairs } from "@/features/bonds";
import type { BondMarks } from "../components/bond-marks-context";
import { buildBondIndex } from "../lib/bond-index";
import type { PoolCandidate } from "../lib/pool";
import { useBondViewStore } from "../store/bond-view-store";
import type { Assignment } from "../types/formation";

interface BondLayerInput {
  /** Whether the open day can still be rearranged; a day already fought shows no marks */
  editable: boolean;
  /** Line-up of the open match, unsaved draft included */
  assignment: Assignment;
  /** Members and Guests by occupant id */
  occupantsById: Map<string, PoolCandidate>;
  /** Occupant ids that may stand in the open day */
  eligibleIds: Set<string>;
  /** Team names, keyed by team number */
  teamNames: TeamNames;
  /** Member being dragged right now */
  draggingId: string | null;
}

/** The Bond layer of the team builder. */
export interface BondLayer {
  /** What the cards draw; null while hidden, not loaded, or the day is fought */
  marks: BondMarks | null;
  isHidden: boolean;
  toggle: () => void;
  /** Whether only the hover and drag lines are off */
  areLinesHidden: boolean;
  toggleLines: () => void;
  /** Why the Bonds are missing, null when they are not */
  errorMessage: string | null;
  retry: () => void;
}

/**
 * Join the Guild's Bonds to the line-up on screen. The line-up works without them, so a failed load
 * only reports itself.
 * @param input - The open day and match
 * @returns The marks to provide, the hide switch and the load failure
 */
export function useBondLayer({
  editable,
  assignment,
  occupantsById,
  eligibleIds,
  teamNames,
  draggingId,
}: BondLayerInput): BondLayer {
  const query = useBondPairs(editable);
  const isHidden = useBondViewStore((state) => state.isHidden);
  const toggle = useBondViewStore((state) => state.toggleHidden);
  const areLinesHidden = useBondViewStore((state) => state.areLinesHidden);
  const toggleLines = useBondViewStore((state) => state.toggleLinesHidden);
  const isShown = editable && !isHidden;

  const marks = useMemo(() => {
    if (!isShown || !query.data) return null;

    // A pair naming someone the roster on screen does not hold has no card and no name to show.
    const index = buildBondIndex(
      query.data.filter(({ characterIds }) =>
        characterIds.every((id) => occupantsById.has(id))
      ),
      assignment
    );

    return {
      index,
      draggingId,
      nameOf: (id: string) => occupantsById.get(id)!.name,
      placeOf: (id: string) => {
        const team = index.teamOf(id);
        if (team !== undefined) return teamNames[String(team)] || `Đội ${team}`;
        return eligibleIds.has(id) ? "chưa xếp" : "không tham gia ngày này";
      },
    };
  }, [isShown, query.data, occupantsById, assignment, eligibleIds, teamNames, draggingId]);

  const hasFailed = editable && query.isError && !query.data;

  return {
    marks,
    isHidden,
    toggle,
    areLinesHidden,
    toggleLines,
    errorMessage: hasFailed
      ? query.error?.message || "Không tải được Nhất Tuyến Khiên."
      : null,
    retry: () => void query.refetch(),
  };
}

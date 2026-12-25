import { parseSlotId, type SlotCoordinates } from "@guild/shared/lib";
import type { BondPair } from "@guild/shared/schemas";

import type { Assignment } from "../types/formation";

/** How a thread stands out while the mouse rests on a member of its team. */
export type BondEmphasis = "normal" | "strong" | "faded";

/** One thread as it passes one slot. */
export interface BondLane {
  /** 0-based lane inside the team, ordered by the group's topmost member */
  lane: number;
  /** Whether the thread runs on to the slot above */
  hasUp: boolean;
  /** Whether the thread runs on to the slot below */
  hasDown: boolean;
  /** Whether this slot's occupant is tied to the thread */
  hasKnot: boolean;
  emphasis: BondEmphasis;
}

/** Who is bonded to whom, read against the line-up on screen. */
export interface BondIndex {
  /** Everyone holding a Bond with this member, wherever they stand */
  partnersOf: (id: string) => string[];
  /** Those standing in the same team: the Bonds that count in this match */
  activePartnersOf: (id: string) => string[];
  /** Team the member stands in, undefined when not placed */
  teamOf: (id: string) => number | undefined;
  /** Threads passing a slot; `hoveredId` picks the one to bring forward */
  lanesOf: (slotId: string, hoveredId?: string | null) => BondLane[];
}

/** One connected group of bonded members inside a team. */
interface BondGroup {
  members: Set<string>;
  positions: number[];
}

/**
 * Index the Guild's Bonds against one match's line-up. Members of one team joined by Bonds, directly
 * or through a third, form one group and share one thread.
 * @param pairs - The Guild's Bonds
 * @param assignment - Line-up shown, saved or draft
 * @returns The lookups the Bond marks read
 */
export function buildBondIndex(
  pairs: BondPair[],
  assignment: Assignment
): BondIndex {
  const partners = new Map<string, string[]>();
  for (const {
    characterIds: [first, second],
  } of pairs) {
    partners.set(first, [...(partners.get(first) ?? []), second]);
    partners.set(second, [...(partners.get(second) ?? []), first]);
  }

  const seats = new Map<string, SlotCoordinates>();
  for (const [slotId, id] of Object.entries(assignment)) {
    const slot = parseSlotId(slotId);
    if (id && slot) seats.set(id, slot);
  }

  const partnersOf = (id: string) => partners.get(id) ?? [];
  const teamOf = (id: string) => seats.get(id)?.team;
  const activePartnersOf = (id: string) => {
    const team = teamOf(id);
    if (team === undefined) return [];
    return partnersOf(id).filter((partner) => teamOf(partner) === team);
  };

  // Walked top slot first, so a team's groups come out already ordered by their topmost member.
  const groupsByTeam = new Map<number, BondGroup[]>();
  const grouped = new Set<string>();
  const topFirst = [...seats].sort(([, a], [, b]) => a.position - b.position);
  for (const [id, { team }] of topFirst) {
    if (grouped.has(id) || activePartnersOf(id).length === 0) continue;

    // A Set iterates the ids added while it is being walked, which makes it the queue too.
    const members = new Set([id]);
    for (const member of members) {
      grouped.add(member);
      for (const partner of activePartnersOf(member)) members.add(partner);
    }

    const positions = [...members].map((member) => seats.get(member)!.position);
    groupsByTeam.set(team, [
      ...(groupsByTeam.get(team) ?? []),
      { members, positions },
    ]);
  }

  const lanesOf = (slotId: string, hoveredId?: string | null) => {
    const slot = parseSlotId(slotId);
    if (!slot) return [];

    const groups = groupsByTeam.get(slot.team) ?? [];
    const hovered = hoveredId
      ? groups.find((group) => group.members.has(hoveredId))
      : undefined;

    return groups.flatMap((group, lane): BondLane[] => {
      const first = Math.min(...group.positions);
      const last = Math.max(...group.positions);
      if (slot.position < first || slot.position > last) return [];

      return [
        {
          lane,
          hasUp: slot.position > first,
          hasDown: slot.position < last,
          hasKnot: group.positions.includes(slot.position),
          emphasis: !hovered ? "normal" : hovered === group ? "strong" : "faded",
        },
      ];
    });
  };

  return { partnersOf, activePartnersOf, teamOf, lanesOf };
}

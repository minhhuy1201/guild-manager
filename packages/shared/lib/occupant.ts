/**
 * Who stands in a formation slot. `MatchFormation.slots` maps a slot id to an occupant id: a Member's
 * characterId as is, or a Guest's id behind `GUEST_OCCUPANT_PREFIX`. A characterId is a slug with no
 * `:`, so the two never collide. Read an occupant id only through this module (`occupantOf`,
 * `tryOccupantOf`, `isGuestOccupantId`): reading it as a characterId mistakes a Guest for a Member.
 */

/** What a Guest's occupant id starts with. */
export const GUEST_OCCUPANT_PREFIX = 'guest:';

/** The person an occupant id points at, tagged by kind. */
export type Occupant =
  | { kind: 'member'; characterId: string }
  | { kind: 'guest'; guestId: string };

/**
 * The occupant id a Guest takes in `MatchFormation.slots`.
 * @param guestId - The Guest's id
 * @returns `guest:<guestId>`
 */
export function guestOccupantId(guestId: string): string {
  return `${GUEST_OCCUPANT_PREFIX}${guestId}`;
}

/**
 * Whether an occupant id names a Guest, even a malformed `guest:` with no id (which `occupantOf`
 * rejects). Use it where a bad id must be handled instead of thrown on.
 * @param occupantId - A value of `MatchFormation.slots`
 * @returns true when the id carries the Guest prefix
 */
export function isGuestOccupantId(occupantId: string): boolean {
  return occupantId.startsWith(GUEST_OCCUPANT_PREFIX);
}

/**
 * Parse an occupant id without throwing.
 * @param occupantId - A value of `MatchFormation.slots`
 * @returns A Guest when the id carries the prefix, otherwise a Member; null for a `guest:` with no id
 */
export function tryOccupantOf(occupantId: string): Occupant | null {
  if (!isGuestOccupantId(occupantId)) {
    return { kind: 'member', characterId: occupantId };
  }

  const guestId = occupantId.slice(GUEST_OCCUPANT_PREFIX.length);
  if (guestId === '') return null;

  return { kind: 'guest', guestId };
}

/**
 * Parse an occupant id.
 * @param occupantId - A value of `MatchFormation.slots`
 * @returns A Guest when the id carries the prefix, otherwise a Member
 * @throws Error when the prefix carries no Guest id
 */
export function occupantOf(occupantId: string): Occupant {
  const occupant = tryOccupantOf(occupantId);
  if (occupant === null) {
    throw new Error(`Occupant id "${occupantId}" carries no Guest id.`);
  }

  return occupant;
}

/**
 * Who stands in a formation slot. `MatchFormation.slots` maps a slot id to an occupant id: a Member's
 * characterId as is, or a Guest's id behind `GUEST_OCCUPANT_PREFIX`. A characterId is a slug with no
 * `:`, so the two never collide. Read an occupant id only through `occupantOf`: reading it as a
 * characterId mistakes a Guest for a Member.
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
 * Parse an occupant id.
 * @param occupantId - A value of `MatchFormation.slots`
 * @returns A Guest when the id carries the prefix, otherwise a Member
 * @throws Error when the prefix carries no Guest id
 */
export function occupantOf(occupantId: string): Occupant {
  if (!occupantId.startsWith(GUEST_OCCUPANT_PREFIX)) {
    return { kind: 'member', characterId: occupantId };
  }

  const guestId = occupantId.slice(GUEST_OCCUPANT_PREFIX.length);
  if (guestId === '') {
    throw new Error(`Occupant id "${occupantId}" carries no Guest id.`);
  }

  return { kind: 'guest', guestId };
}

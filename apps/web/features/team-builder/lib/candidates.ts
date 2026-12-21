import { guestOccupantId } from "@guild/shared/lib";
import type { Character, Guest } from "@guild/shared/schemas";

import type { PoolCandidate } from "./pool";

/**
 * Members as pool candidates, under their own character id.
 * @param characters - Guild roster
 * @returns One candidate per Member
 */
export function toMemberCandidates(characters: Character[]): PoolCandidate[] {
  return characters.map((character) => ({ ...character, isGuest: false }));
}

/**
 * Guests as pool candidates. The id is the occupant id a slot stores, so everything downstream
 * keeps treating an id as an opaque string.
 * @param guests - The Guild's Guests
 * @returns One candidate per Guest, id `guest:<guestId>`
 */
export function toGuestCandidates(guests: Guest[]): PoolCandidate[] {
  return guests.map((guest) => ({
    id: guestOccupantId(guest.id),
    name: guest.name,
    guildClass: guest.guildClass,
    isGuest: true,
  }));
}

import { assertNever, guestOccupantId, occupantOf } from '@guild/shared/lib';
import type { MatchFormation } from '@guild/shared/schemas';

/**
 * Codec between a match's formation (`MatchFormation`) and the `FormationSlot` rows in the database.
 *
 * The rule for both directions, stated once here: **a row exists when the slot HAS AN OCCUPANT or HAS
 * A NOTE.** A slot that is both empty and note-less has no row, so encoding must take the union of
 * both key sets (walking `slots` alone drops note-only slots) and decoding must filter each column
 * separately (`characterId`, `guestId` and `note` can all be null).
 *
 * An occupant id is a Member's characterId or a Guest's `guest:<id>` (`occupantOf`); it goes to
 * `characterId` or `guestId`, never both, the rule the `FormationSlot_one_occupant` CHECK holds.
 *
 * `prisma/schema.prisma` states the same rule on the data side; this file is the only place it
 * becomes code.
 */

/** One `FormationSlot` row — produced when writing, consumed when reading. */
export interface SlotRow {
  slotId: string;
  characterId: string | null;
  guestId: string | null;
  note: string | null;
}

/** A row known to have a note. */
type AnnotatedRow = SlotRow & { note: string };

/**
 * Turn a match's formation into `FormationSlot` rows.
 * @param match - The match's formation and notes, occupants already filtered
 * @returns Rows for Prisma's nested create; order is meaningless
 */
export function encodeMatch(match: MatchFormation): SlotRow[] {
  const slotIds = new Set([
    ...Object.keys(match.slots),
    ...Object.keys(match.notes),
  ]);

  return [...slotIds].map((slotId) => ({
    slotId,
    ...occupantColumns(match.slots[slotId]),
    note: match.notes[slotId] ?? null,
  }));
}

/**
 * The occupant columns of one row.
 * @param occupantId - The slot's occupant id; undefined for a note-only slot
 * @returns `characterId` and `guestId`, at most one of them set
 */
function occupantColumns(
  occupantId: string | undefined,
): Pick<SlotRow, 'characterId' | 'guestId'> {
  if (occupantId === undefined) return { characterId: null, guestId: null };

  const occupant = occupantOf(occupantId);
  switch (occupant.kind) {
    case 'member':
      return { characterId: occupant.characterId, guestId: null };
    case 'guest':
      return { characterId: null, guestId: occupant.guestId };
    default:
      return assertNever(occupant);
  }
}

/**
 * Rebuild a match's formation from its `FormationSlot` rows.
 * The inverse of `encodeMatch`: `decodeMatch(encodeMatch(x))` deep-equals `x`.
 * @param rows - Rows of one match, in any order
 * @returns The match's formation; no rows yields `{ slots: {}, notes: {} }`
 */
export function decodeMatch(rows: SlotRow[]): MatchFormation {
  return {
    slots: Object.fromEntries(
      rows.flatMap((row) => {
        const occupantId = occupantIdOf(row);

        return occupantId === null ? [] : [[row.slotId, occupantId] as const];
      }),
    ),
    notes: Object.fromEntries(
      rows.filter(isAnnotated).map((row) => [row.slotId, row.note] as const),
    ),
  };
}

/**
 * The occupant id of a row.
 * @param row - Row to read
 * @returns The Member's characterId, the Guest's occupant id, or null when nobody is placed
 */
function occupantIdOf(row: SlotRow): string | null {
  if (row.characterId !== null) return row.characterId;
  if (row.guestId !== null) return guestOccupantId(row.guestId);

  return null;
}

/**
 * Whether this row has a note.
 * @param row - Row to test
 * @returns true when `note` is not null, narrowing the row's type
 */
function isAnnotated(row: SlotRow): row is AnnotatedRow {
  return row.note !== null;
}

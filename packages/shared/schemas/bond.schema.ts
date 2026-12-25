import { z } from "zod";

import { characterSchema } from "./character.schema";

/** One of the caller's Bonds: the member on the other side, whoever declared it. */
export const ownBondSchema = z.object({
  characterId: characterSchema.shape.id,
  name: characterSchema.shape.name,
  guildClass: characterSchema.shape.guildClass,
});

export type OwnBond = z.infer<typeof ownBondSchema>;

/** A Bond as the team builder reads it: the two members, in no meaningful order. */
export const bondPairSchema = z.object({
  characterIds: z.tuple([characterSchema.shape.id, characterSchema.shape.id]),
});

export type BondPair = z.infer<typeof bondPairSchema>;

/**
 * A manager's save of another member's Bonds: who to add and who to remove, never the final list, so
 * a dialog opened earlier cannot drop a Bond declared since.
 */
export const bondChangeSchema = z.object({
  add: z.array(characterSchema.shape.id),
  remove: z.array(characterSchema.shape.id),
});

export type BondChange = z.infer<typeof bondChangeSchema>;

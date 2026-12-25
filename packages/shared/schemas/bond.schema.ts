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

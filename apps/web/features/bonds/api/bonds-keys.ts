/** Query key factory for the Bond domain. */
export const bondKeys = {
  all: ["bonds"] as const,
  /** The signed-in member's own Bonds. */
  own: () => [...bondKeys.all, "own"] as const,
  /** Another member's Bonds, as a manager reads them. */
  member: (characterId: string) =>
    [...bondKeys.all, "member", characterId] as const,
  /** Every Bond of the active Guild. */
  pairs: () => [...bondKeys.all, "pairs"] as const,
};

/** Query key factory for the POV domain. Imports nothing, so `lib/cache-graph.ts` may read it. */
export const povKeys = {
  all: ["pov"] as const,
  /** The started battle days with their POV counts. */
  days: () => [...povKeys.all, "days"] as const,
  /** One battle day's POVs, grouped by match. */
  day: (sessionId: string) => [...povKeys.all, "day", sessionId] as const,
  /** The caller's own POVs across every day. */
  mine: () => [...povKeys.all, "mine"] as const,
  /** Who viewed one POV. */
  insight: (id: string) => [...povKeys.all, "insight", id] as const,
};

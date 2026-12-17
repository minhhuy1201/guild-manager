/** Query key factory for the POV domain. Imports nothing, so `lib/cache-graph.ts` may read it. */
export const povKeys = {
  all: ["pov"] as const,
  /** One page of the started battle days; every page sits under `["pov", "days"]`. */
  days: (query: Readonly<Record<string, unknown>>) => [...povKeys.all, "days", query] as const,
  /** One battle day's POVs, grouped by match. */
  day: (sessionId: string) => [...povKeys.all, "day", sessionId] as const,
  /** One page of the caller's own POVs; every page sits under `["pov", "mine"]`. */
  mine: (query: Readonly<Record<string, unknown>>) => [...povKeys.all, "mine", query] as const,
  /** The recent matches the submit dialog offers. */
  matches: () => [...povKeys.all, "matches"] as const,
};

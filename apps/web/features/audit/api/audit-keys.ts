/** Query key factory for the audit log. Imports nothing, so `lib/cache-graph.ts` may read it. */
export const auditKeys = {
  all: ["audit"] as const,
  /** One page of the log; every page sits under `["audit", "page"]`. */
  page: (query: Readonly<Record<string, unknown>>) => [...auditKeys.all, "page", query] as const,
};

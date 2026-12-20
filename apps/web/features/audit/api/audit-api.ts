"use server";

import { auditQuerySchema, type AuditPage, type AuditQuery } from "@guild/shared/schemas";

import { authHeader } from "@/features/auth/server";
import { type ActionResult, toActionResult } from "@/lib/action-result";
import { apiFetch } from "@/lib/api-client";
import { pagedHref } from "@/lib/paged-query";

/**
 * Get one page of the audit log, newest first. An Admin reads every Guild (narrowed by the Guild
 * filter); a Guild Leader reads their own Guild's.
 * @param query - The page, its size and the filters
 * @returns The page of entries, with their total
 */
export async function fetchAuditPage(query: AuditQuery): Promise<ActionResult<AuditPage>> {
  return toActionResult(async () =>
    apiFetch<AuditPage>(pagedHref("/audit", auditQuerySchema, query), {
      headers: await authHeader(),
    })
  );
}

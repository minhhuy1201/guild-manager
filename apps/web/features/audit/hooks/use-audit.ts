"use client";

import { auditQuerySchema } from "@guild/shared/schemas";

import { usePagedList } from "@/hooks/use-paged-list";
import { fromAction } from "@/lib/action-result";
import { auditKeys } from "../api/audit-keys";
import { fetchAuditPage } from "../api/audit-api";

/**
 * One page of the audit log, newest first. Page, size and filters live in the address.
 * @returns The paged list: query, pagination bar props and the page result
 */
export function useAuditLog() {
  return usePagedList({
    schema: auditQuerySchema,
    queryKey: auditKeys.page,
    fetchPage: fromAction(fetchAuditPage),
  });
}

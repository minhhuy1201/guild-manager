"use client";

import { useQuery } from "@tanstack/react-query";
import { fromAction } from "@/lib/action-result";

import { fetchClassSync } from "../api/members-api";
import { memberKeys } from "../api/members-keys";

/**
 * Query whether a member's class is overwritten from Discord at sign-in.
 * @returns The TanStack query result (data is `{ isSynced }`)
 */
export function useClassSync() {
  return useQuery({
    queryKey: memberKeys.classSync(),
    queryFn: fromAction(fetchClassSync),
  });
}

"use client";

import type { ReactNode } from "react";

import { ErrorState, type ErrorBackLink } from "@/components/shared/error-state";
import type { QueryGroupState } from "@/lib/query-group";

interface QueryBoundaryProps {
  /** Combined state of the queries the content needs. */
  state: QueryGroupState;
  /** Placeholder shown while the group is still loading. */
  skeleton: ReactNode;
  /** Content rendered once every query has resolved. */
  children: ReactNode;
  /** For a screen read by id: where a 404 sends the user instead of offering a retry. */
  notFoundBack?: ErrorBackLink;
}

/**
 * Renders content once a query group is ready, and the error block or the
 * skeleton until then. The order is fixed — error first, loading second — so a
 * group where one query failed while another is still running shows the failure
 * instead of a skeleton that would never finish.
 *
 * Presentational shell only: it does not wrap the branches in a Card, because
 * each screen puts its own chrome around them.
 * @param state - Combined state of the group, from `combineQueries`
 * @param skeleton - Placeholder for the loading branch
 * @param children - Content for the resolved branch
 * @param notFoundBack - Link shown for a 404 in place of the retry
 * @returns One of the three branches
 */
export function QueryBoundary({
  state,
  skeleton,
  children,
  notFoundBack,
}: QueryBoundaryProps) {
  if (state.isError) {
    if (state.isNotFound && notFoundBack) {
      return <ErrorState message={state.errorMessage} back={notFoundBack} />;
    }

    return <ErrorState message={state.errorMessage} onRetry={state.refetch} />;
  }

  if (state.isPending) return skeleton;

  return children;
}

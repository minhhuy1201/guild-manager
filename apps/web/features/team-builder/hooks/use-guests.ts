"use client";

import { useQuery } from "@tanstack/react-query";
import { fromAction } from "@/lib/action-result";

import { fetchGuests } from "../api/team-builder-api";
import { teamBuilderKeys } from "../api/team-builder-keys";

/**
 * The active Guild's Guests. One list for every scrim day, so the key takes no week or session.
 * @returns TanStack query holding the Guests, ordered by name
 */
export function useGuests() {
  return useQuery({
    queryKey: teamBuilderKeys.guests(),
    queryFn: fromAction(fetchGuests),
  });
}

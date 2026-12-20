"use client";

import { useQuery } from "@tanstack/react-query";

import { fromAction } from "@/lib/action-result";
import { fetchAnnouncementLinks } from "../api/team-builder-api";
import { teamBuilderKeys } from "../api/team-builder-keys";

/**
 * The active Guild's role and "Báo bận" channel, for the announcement text an admin copies by hand.
 * Switching Guild reloads the page, so the cache never carries the other Guild's ids.
 * @returns TanStack query holding the two ids, each null where the Guild has not picked one
 */
export function useAnnouncementLinks() {
  return useQuery({
    queryKey: teamBuilderKeys.announcementLinks(),
    queryFn: fromAction(fetchAnnouncementLinks),
  });
}

"use client";

import { useEffect, useState } from "react";
import { focusManager, useQueryClient } from "@tanstack/react-query";
import type { GuildId } from "@guild/shared/schemas";

import { fetchActiveGuild } from "../api/switch-guild";
import { guildChannel } from "../lib/guild-channel";

/**
 * Watch for the Guild cookie, shared by every tab, moving away from the Guild this tab shows. Another
 * tab says so on `guildChannel`; a tab that slept through the message asks the server when it is
 * looked at again.
 *
 * While they differ, TanStack Query is told the window is not focused, so no background refetch puts
 * the other Guild's data under this tab's drafts. Once they agree again, everything is read anew.
 * @param shownGuildId - The Guild this tab was loaded on
 * @returns The Guild requests act on when it is another one (null otherwise), and `dismiss` for the
 * caller that just wrote the cookie back
 */
export function useStaleGuild(shownGuildId: GuildId) {
  // Kept from the first render: a `router.refresh()` would hand the new Guild down as a prop while
  // the tab's drafts still belong to the old one.
  const [tabGuildId] = useState(shownGuildId);
  const [activeGuildId, setActiveGuildId] = useState(tabGuildId);
  const isStale = activeGuildId !== tabGuildId;
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = guildChannel();

    /**
     * Take the Guild another tab just picked.
     * @param event - Its message
     */
    function hear(event: MessageEvent<GuildId>) {
      setActiveGuildId(event.data);
    }

    /** Compare with the server's answer when the tab comes back from the background. */
    async function check() {
      if (document.visibilityState !== "visible") return;

      // Offline: `fetch` rejects. Nothing is known, so nothing changes; the next look asks again.
      const guildId = await fetchActiveGuild().catch(() => null);
      if (guildId !== null) setActiveGuildId(guildId);
    }

    channel.addEventListener("message", hear);
    document.addEventListener("visibilitychange", check);

    return () => {
      channel.removeEventListener("message", hear);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  useEffect(() => {
    if (!isStale) return;
    focusManager.setFocused(false);

    return () => {
      focusManager.setFocused(undefined);
      void queryClient.invalidateQueries();
    };
  }, [isStale, queryClient]);

  return {
    otherGuildId: isStale ? activeGuildId : null,
    tabGuildId,
    dismiss: () => setActiveGuildId(tabGuildId),
  };
}

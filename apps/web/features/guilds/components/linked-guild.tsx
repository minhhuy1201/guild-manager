"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { GUILD_LINK_PARAM } from "@guild/shared/lib";
import type { GuildId } from "@guild/shared/schemas";

import { QueryBoundary } from "@/components/shared/query-boundary";
import { Skeleton } from "@/components/ui/skeleton";
import { combineQueries } from "@/lib/query-group";

import { useFollowGuild } from "../hooks/use-follow-guild";

interface LinkedGuildProps {
  /** The Guild to move to, null when the link moves nobody */
  guildId: GuildId | null;
}

/**
 * Carry out a link that names a Guild. With a Guild to move to, it switches in place and reloads the
 * same address; the reloaded page passes null. Without one, it takes the parameter off the address,
 * so a later reload does not move the Admin back.
 * @param props - See `LinkedGuildProps`
 * @returns The loading or failure state of the switch, nothing when there is none
 */
export function LinkedGuild({ guildId }: LinkedGuildProps) {
  const { replace } = useRouter();
  const follow = useFollowGuild(guildId);

  useEffect(() => {
    if (guildId !== null) return;

    const url = new URL(window.location.href);
    url.searchParams.delete(GUILD_LINK_PARAM);
    replace(`${url.pathname}${url.search}`, { scroll: false });
  }, [guildId, replace]);

  if (guildId === null) return null;

  const state = combineQueries(
    [
      {
        // Stays pending after a successful switch too: the reload takes the page over.
        isPending: !follow.isError,
        isError: follow.isError,
        error: follow.error,
        refetch: () => follow.mutateAsync(guildId),
      },
    ],
    "Không đổi được bang, vui lòng thử lại."
  );

  return (
    <QueryBoundary state={state} skeleton={<Skeleton className="h-64 w-full rounded-container" />}>
      {null}
    </QueryBoundary>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import type { GuildId } from "@guild/shared/schemas";

import { switchGuild } from "../api/switch-guild";

/**
 * Move an Admin to the Guild that owns what the address points at, then load that same address
 * again. Unlike `useSwitchGuild`, it stays on a detail page: the id belongs to the new Guild.
 * It asks once per Guild, so a refused switch is not repeated.
 * @param guildId - The Guild to move to, null while there is none
 * @returns The TanStack mutation; its variables are the Guild asked for
 */
export function useFollowGuild(guildId: GuildId | null) {
  const follow = useMutation({
    mutationFn: switchGuild,
    onSuccess: () => window.location.reload(),
  });
  const followedId = useRef<GuildId | null>(null);
  const { mutate } = follow;

  useEffect(() => {
    if (guildId === null || followedId.current === guildId) return;
    followedId.current = guildId;
    mutate(guildId);
  }, [guildId, mutate]);

  return follow;
}

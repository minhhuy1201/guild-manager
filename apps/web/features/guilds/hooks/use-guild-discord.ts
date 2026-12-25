"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import type {
  ClassRoles,
  UpdateGuildDiscordConfigInput,
} from "@guild/shared/schemas";

import { useInvalidate } from "@/hooks/use-invalidate";
import { fromAction, unwrapAction } from "@/lib/action-result";
import {
  fetchClassRoles,
  fetchDiscordServerOptions,
  fetchGuildDiscordConfig,
  updateClassRoles,
  updateGuildDiscordConfig,
} from "../api/guild-discord-api";
import { guildKeys } from "../api/guilds-keys";

/**
 * Query the active Guild's Discord role, channels and class channels.
 * @returns The TanStack query result
 */
export function useGuildDiscordConfig() {
  return useQuery({
    queryKey: guildKeys.discord(),
    queryFn: fromAction(fetchGuildDiscordConfig),
  });
}

/**
 * Query the Discord server's roles and channels for the dropdowns. Not retried: a failure is a bot
 * that left the server or a wrong server id, and three more calls to Discord change nothing.
 * @returns The TanStack query result
 */
export function useDiscordServerOptions() {
  return useQuery({
    queryKey: guildKeys.server(),
    queryFn: fromAction(fetchDiscordServerOptions),
    retry: false,
  });
}

/**
 * Query the class roles of the Federation.
 * @param isEnabled - Whether the viewer may read them (an Admin); otherwise nothing is fetched
 * @returns The TanStack query result
 */
export function useClassRoles(isEnabled: boolean) {
  return useQuery({
    queryKey: guildKeys.classRoles(),
    queryFn: fromAction(fetchClassRoles),
    enabled: isEnabled,
  });
}

/**
 * The save of the active Guild's role, channels and class channels.
 * @returns The TanStack mutation (use mutateAsync to catch backend errors)
 */
export function useUpdateGuildDiscordConfig() {
  const invalidate = useInvalidate("guild-discord");

  return useMutation({
    mutationFn: (input: UpdateGuildDiscordConfigInput) =>
      updateGuildDiscordConfig(input).then(unwrapAction),
    onSuccess: invalidate,
  });
}

/**
 * The save of the class roles.
 * @returns The TanStack mutation (use mutateAsync to catch backend errors)
 */
export function useUpdateClassRoles() {
  const invalidate = useInvalidate("guild-discord");

  return useMutation({
    mutationFn: (input: ClassRoles) => updateClassRoles(input).then(unwrapAction),
    onSuccess: invalidate,
  });
}

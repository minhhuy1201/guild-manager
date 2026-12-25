"use server";

import type {
  ClassRoles,
  DiscordServerOptions,
  GuildDiscordConfig,
  UpdateGuildDiscordConfigInput,
} from "@guild/shared/schemas";

import { authHeader } from "@/features/auth/server";
import { type ActionResult, toActionResult } from "@/lib/action-result";
import { apiFetch } from "@/lib/api-client";

/**
 * The active Guild's Discord role, channels and class channels.
 * @returns The configuration; a failure value (`ok: false`) when the caller is not an Admin (403)
 */
export async function fetchGuildDiscordConfig(): Promise<
  ActionResult<GuildDiscordConfig>
> {
  return toActionResult(async () =>
    apiFetch<GuildDiscordConfig>("/guilds/discord", {
      headers: await authHeader(),
    })
  );
}

/**
 * Replace the active Guild's Discord role, channels and class channels.
 * @param input - The role, every channel and every class channel; null clears one
 * @returns The configuration as saved; a failure value (`ok: false`) when the role marks the other
 *   Guild (409)
 */
export async function updateGuildDiscordConfig(
  input: UpdateGuildDiscordConfigInput
): Promise<ActionResult<GuildDiscordConfig>> {
  return toActionResult(async () =>
    apiFetch<GuildDiscordConfig>("/guilds/discord", {
      method: "PUT",
      body: JSON.stringify(input),
      headers: await authHeader(),
    })
  );
}

/**
 * The roles and channels of the Discord server, read live by the API with the bot token.
 * @returns The lists; a failure value (`ok: false`, 502) when Discord cannot be read
 */
export async function fetchDiscordServerOptions(): Promise<
  ActionResult<DiscordServerOptions>
> {
  return toActionResult(async () =>
    apiFetch<DiscordServerOptions>("/guilds/discord/server", {
      headers: await authHeader(),
    })
  );
}

/**
 * The Discord role of each class, for the whole Federation.
 * @returns Every class with its role, null where none is picked
 */
export async function fetchClassRoles(): Promise<ActionResult<ClassRoles>> {
  return toActionResult(async () =>
    apiFetch<ClassRoles>("/guilds/class-roles", {
      headers: await authHeader(),
    })
  );
}

/**
 * Replace the class roles.
 * @param input - Every class with its role
 * @returns The class roles as saved; a failure value (`ok: false`, 400) when one role marks two
 *   classes
 */
export async function updateClassRoles(
  input: ClassRoles
): Promise<ActionResult<ClassRoles>> {
  return toActionResult(async () =>
    apiFetch<ClassRoles>("/guilds/class-roles", {
      method: "PUT",
      body: JSON.stringify(input),
      headers: await authHeader(),
    })
  );
}

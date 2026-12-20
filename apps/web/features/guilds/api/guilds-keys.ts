/**
 * Query key factory for the Guild's Discord configuration.
 * Split out of `guild-discord-api.ts` because a `"use server"` file may only export async functions.
 */
export const guildKeys = {
  all: ["guilds"] as const,
  discord: () => [...guildKeys.all, "discord"] as const,
  classRoles: () => [...guildKeys.all, "class-roles"] as const,
  server: () => [...guildKeys.all, "discord-server"] as const,
};

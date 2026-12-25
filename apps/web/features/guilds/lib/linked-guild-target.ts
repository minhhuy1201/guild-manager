import { GuildRole } from "@guild/shared/enums";
import type { GuildId, GuildSummary } from "@guild/shared/schemas";

/**
 * Where a link naming a Guild moves this viewer. Only an Admin is moved, and only to a Guild on
 * their own list: an unknown slug in the cookie would have the API refuse every call.
 * @param role - The viewer's role
 * @param activeGuild - The Guild the viewer is on, null when there is none
 * @param guilds - Every Guild the viewer may pick
 * @param linked - Slug the link names
 * @returns The Guild to move to, null when the link moves nobody
 */
export function linkedGuildTarget(
  role: GuildRole,
  activeGuild: GuildSummary | null,
  guilds: GuildSummary[],
  linked: string
): GuildId | null {
  if (role !== GuildRole.ADMIN || linked === activeGuild?.id) return null;

  return guilds.find((guild) => guild.id === linked)?.id ?? null;
}

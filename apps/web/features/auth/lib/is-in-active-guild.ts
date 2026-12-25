import type { SessionUser } from "@guild/shared/schemas";

/**
 * Whether the viewer's Character is in the Guild they are looking at. Only an Admin can look at
 * another one; "my own" actions there answer 403, so screens hide them.
 * @param session - The signed-in user; `homeGuild` is null without a Character
 * @returns false in another Guild, and without a Character
 */
export function isInActiveGuild(session: Pick<SessionUser, "homeGuild" | "activeGuild">): boolean {
  return session.homeGuild?.id === session.activeGuild.id;
}

/**
 * Whether the viewer has a Character and it belongs to another Guild than the active one. Unlike
 * `!isInActiveGuild`, an account without a Character is not visiting: screens keep what they show it.
 * @param session - The signed-in user
 * @returns true only for a Character looking at another Guild
 */
export function isVisitingGuild(session: Pick<SessionUser, "homeGuild" | "activeGuild">): boolean {
  return session.homeGuild !== null && !isInActiveGuild(session);
}

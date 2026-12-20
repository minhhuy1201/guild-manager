import type { GuildMember } from "@guild/shared/schemas";

/**
 * Whether a member has no Discord account linked yet. Such a row is either pre-created and waiting
 * for its owner, or the duplicate left when the owner signed in before an Admin linked it.
 * @param member - The member row
 * @returns true when no Discord ID is set
 */
export function isUnlinked(member: Pick<GuildMember, "discordId">): boolean {
  return member.discordId === null;
}

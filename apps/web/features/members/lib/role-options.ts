import { GUILD_ROLE_OPTIONS, GuildRole } from "@guild/shared/enums";

/** Roles a Guild Leader hands out: an Admin alone appoints a Guild Leader or an Admin. */
const LEADER_ROLE_OPTIONS: readonly GuildRole[] = [
  GuildRole.MEMBER,
  GuildRole.MANAGER,
];

/**
 * The roles a viewer may pick in the member form.
 *
 * Courtesy only, like `memberAccess`: `CharactersService` refuses any other role.
 * @param viewerRole - Role of the signed-in viewer, undefined while the session loads
 * @returns Every role for an Admin, Member and Manager for a Guild Leader, none for anyone else
 */
export function roleOptionsFor(
  viewerRole: GuildRole | undefined
): readonly GuildRole[] {
  switch (viewerRole) {
    case GuildRole.ADMIN:
      return GUILD_ROLE_OPTIONS;
    case GuildRole.GUILD_LEADER:
      return LEADER_ROLE_OPTIONS;
    default:
      return [];
  }
}

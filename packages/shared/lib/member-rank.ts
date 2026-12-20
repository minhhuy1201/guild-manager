import { GUILD_ROLE_OPTIONS, GuildRole } from "../enums/role.enum";

/**
 * Roles only an Admin hands out, takes away, or writes the row of. A Guild Leader below them may
 * write everyone else in their Guild. The one place this rank rule is declared: the API enforces
 * it and the web hides the controls it would refuse.
 */
export const ADMIN_MANAGED_ROLES: readonly GuildRole[] = [
  GuildRole.ADMIN,
  GuildRole.GUILD_LEADER,
];

/**
 * The roles someone may give a member.
 * @param actorRole - Role of who writes, undefined while a session loads
 * @returns Every role for an Admin, those outside {@link ADMIN_MANAGED_ROLES} for a Guild Leader,
 * none for anyone else
 */
export function assignableRoles(
  actorRole: GuildRole | undefined,
): readonly GuildRole[] {
  switch (actorRole) {
    case GuildRole.ADMIN:
      return GUILD_ROLE_OPTIONS;
    case GuildRole.GUILD_LEADER:
      return GUILD_ROLE_OPTIONS.filter(
        (role) => !ADMIN_MANAGED_ROLES.includes(role),
      );
    default:
      return [];
  }
}

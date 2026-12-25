import {
  GuildRole,
  type Capability,
  type GrantableCommand,
} from '@guild/shared/enums';
import { assertNever } from '@guild/shared/lib';

/** The role fields a member carries into a Guild, with the Grants that belong to them. */
export interface MovedRole {
  role: GuildRole;
  capabilities: Capability[];
  grantedCommands: GrantableCommand[];
}

/**
 * What a member's role becomes when they change Guild: a Manager and a Guild Leader hold office in
 * the Guild that appointed them, so they arrive in the new one as a Member. Grants go for the same
 * reason. An Admin manages every Guild and stays one.
 *
 * The switch ends in `assertNever`: a role added to the enum cannot be missed here.
 * @param role - The member's role before the move
 * @returns The role and the emptied Grant lists to write with the new Guild
 */
export function roleAfterMove(role: GuildRole): MovedRole {
  switch (role) {
    case GuildRole.ADMIN:
    case GuildRole.MEMBER:
      return { role, capabilities: [], grantedCommands: [] };
    case GuildRole.MANAGER:
    case GuildRole.GUILD_LEADER:
      return { role: GuildRole.MEMBER, capabilities: [], grantedCommands: [] };
    default:
      return assertNever(role);
  }
}

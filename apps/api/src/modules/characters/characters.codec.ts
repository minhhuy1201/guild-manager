import {
  GuildRole,
  type Capability,
  type GrantableCommand,
  type GuildClass,
} from '@guild/shared/enums';
import {
  characterSchema,
  guildMemberSchema,
  type Character,
  type GuildMember,
} from '@guild/shared/schemas';

import type { Grants } from '../../common';
import { verifyResponse } from '../../config';

/** The Character columns the codec needs to build a response. */
export type CharacterRow = {
  id: string;
  name: string;
  guildClass: string;
};

/**
 * Turn a Character row into the object returned to the client.
 * @param row - Row read from Prisma
 * @returns The contract-shaped character
 */
export function toCharacter(row: CharacterRow): Character {
  return verifyResponse(characterSchema, {
    id: row.id,
    name: row.name,
    // Prisma emits a string literal union, the shared enum is a TS enum — same values, constrained
    // by the database enum, so the cast is safe. `verifyResponse` is what asserts that outside
    // production: a cast is not checked by the compiler.
    guildClass: row.guildClass as GuildClass,
  } satisfies Character);
}

/** The Character columns the admin codec needs. */
export type GuildMemberRow = CharacterRow & {
  guildId: string;
  discordId: string | null;
  discordUsername: string | null;
  /** Discord avatar hash. Not in `guildMemberSchema`: the admin screen shows no picture. */
  discordAvatar: string | null;
  lastLoginAt: Date | null;
  role: string;
  capabilities: string[];
  grantedCommands: string[];
};

/**
 * The role carried by a member row, as the shared enum.
 * Prisma types the column as its own string literal union; the values come from the database enum,
 * which is kept in step with `GuildRole`, so the cast is safe. Lives here because translating a
 * stored row into contract types is the codec's job, and both callers otherwise repeat the cast.
 * @param row - The member row, null when the Discord ID belongs to nobody
 * @returns The role, or null when there is no row
 */
export function memberRole(row: { role: string } | null): GuildRole | null {
  return row === null ? null : (row.role as GuildRole);
}

/**
 * The Grants a member holds, as the shared enums.
 * Only a Manager has any: the member service empties both lists whenever a member leaves that role,
 * and this keeps a stale list from reaching anyone else.
 * @param row - The member row, null when there is none
 * @param role - The role the member acts with, which may differ from the stored one (a rescue ID)
 * @returns The row's two lists for a Manager, empty lists otherwise
 */
export function grantsOf(
  row: { capabilities: string[]; grantedCommands: string[] } | null,
  role: GuildRole,
): Grants {
  if (role !== GuildRole.MANAGER || row === null) {
    return { capabilities: [], grantedCommands: [] };
  }

  // Same cast as `memberRole`: the database enums are kept in step with the shared ones.
  return {
    capabilities: row.capabilities as Capability[],
    grantedCommands: row.grantedCommands as GrantableCommand[],
  };
}

/**
 * Turn a Character row into the admin-screen object (with the Discord identity).
 * @param row - Row read from Prisma
 * @returns The contract-shaped member, timestamps as ISO strings
 */
export function toGuildMember(row: GuildMemberRow): GuildMember {
  return verifyResponse(guildMemberSchema, {
    id: row.id,
    name: row.name,
    guildClass: row.guildClass as GuildClass,
    guildId: row.guildId,
    discordId: row.discordId,
    discordUsername: row.discordUsername,
    lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
    role: row.role as GuildRole,
    // Same cast as `role`: database enums kept in step with the shared ones.
    capabilities: row.capabilities as Capability[],
    grantedCommands: row.grantedCommands as GrantableCommand[],
  } satisfies GuildMember);
}

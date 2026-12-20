import type {
  Capability,
  GrantableCommand,
  GuildClass,
  GuildRole,
} from '@guild/shared/enums';
import type { MemberSnapshot } from '@guild/shared/schemas';

/** The member columns an audit entry keeps, as a row or a response carries them. */
export interface SnapshotSource {
  name: string;
  guildClass: string;
  role: string;
  capabilities: readonly string[];
  grantedCommands: readonly string[];
  discordId: string | null;
  guildId: string;
}

/**
 * The fields of a member the "Nhật ký" shows before and after a change: role, Grants, Discord ID,
 * Guild, class and name. A fresh copy, so a later write to the row cannot rewrite the entry.
 * @param member - A member row or response
 * @returns The snapshot
 */
export function toMemberSnapshot(member: SnapshotSource): MemberSnapshot {
  return {
    name: member.name,
    // The database enums are kept in step with the shared ones, as in `characters.codec`.
    guildClass: member.guildClass as GuildClass,
    role: member.role as GuildRole,
    capabilities: [...member.capabilities] as Capability[],
    grantedCommands: [...member.grantedCommands] as GrantableCommand[],
    discordId: member.discordId,
    guildId: member.guildId,
  };
}

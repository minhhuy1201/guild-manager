import { GuildRole } from '@guild/shared/enums';
import type { GuildId } from '@guild/shared/schemas';

import type { ResolvedActor } from './actor-resolver';

/**
 * The Guild a button press acts in. Only an Admin acts across Guilds, so only theirs follows the
 * member the button names; everyone else stays in their own, where a member or day of another
 * Guild is refused as missing.
 * @param resolved - Who pressed, already resolved to a role and a Guild
 * @param findMember - Reads the named member's row; called for an Admin only
 * @returns The named member's Guild for an Admin (their resolved Guild when the row is gone), else
 *   the resolved Guild
 */
export async function actingGuildOf(
  resolved: ResolvedActor,
  findMember: () => Promise<{ guildId: GuildId } | null>,
): Promise<GuildId> {
  if (resolved.actor.role !== GuildRole.ADMIN) return resolved.guildId;

  return (await findMember())?.guildId ?? resolved.guildId;
}

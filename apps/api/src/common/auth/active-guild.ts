import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { GuildRole } from '@guild/shared/enums';
import type { GuildId } from '@guild/shared/schemas';

import type { CurrentActor } from './actor-lookup';

/** The Guild a rescue admin, who has no member row and so no Guild, acts on until they pick one. */
export const DEFAULT_GUILD_ID: GuildId = 'giang-ho';

/** Message when an Admin asks for a Guild that does not exist. */
export const UNKNOWN_GUILD = 'Bang được chọn không tồn tại.';

/** Message for someone with no member row and no Guild; same sentence as `MemberGuard`. */
const NO_GUILD =
  'Chỉ thành viên hiện tại của guild mới dùng được chức năng này.';

/**
 * The Guild a request acts on. The one place that decides it: no controller reads the header itself.
 *
 * Only an Admin picks a Guild; everyone else is always in their own, whatever header they send, so a
 * typed header cannot reach the other Guild.
 * @param actor - The caller's role and own Guild, read from the database on this request
 * @param requested - The active-Guild header as sent; empty counts as absent
 * @param guildIds - Every Guild id that exists
 * @returns The active Guild id
 * @throws BadRequestException when an Admin asks for a Guild that does not exist
 * @throws ForbiddenException when a caller who is not an Admin has no Guild (no member row left)
 */
export function resolveActiveGuild(
  actor: Pick<CurrentActor, 'role' | 'homeGuildId'>,
  requested: string | undefined,
  guildIds: readonly GuildId[],
): GuildId {
  if (actor.role !== GuildRole.ADMIN) {
    if (actor.homeGuildId === null) throw new ForbiddenException(NO_GUILD);

    return actor.homeGuildId;
  }

  if (!requested) return actor.homeGuildId ?? DEFAULT_GUILD_ID;
  if (!guildIds.includes(requested)) {
    throw new BadRequestException(UNKNOWN_GUILD);
  }

  return requested;
}

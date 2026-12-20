import { AuditSource, type AuditResult } from '@guild/shared/enums';

import type { AuditEntryInput } from '../../common';
import type { ResolvedActor } from './actor-resolver';

/** The action a "Gửi lại" press on a Team notice alert is logged under. */
export const TEAM_NOTICE_RETRY_ACTION = 'Nút: gửi lại Team notice';

/** The action an attendance button pressed for someone else is logged under. */
export const ATTENDANCE_ON_BEHALF_ACTION = 'Nút: điểm danh hộ';

/**
 * The audit entry of something a person did in Discord.
 * @param caller - Who acted, already resolved to a role and a Guild
 * @param discordId - Their Discord ID, read from the signed interaction
 * @param action - A command (`/thong-bao`) or a button name
 * @param result - How it ended
 * @param details - What the command was given, or what the button acted on
 * @param targetId - The member acted on, when there is one
 * @returns The entry
 */
export function botEntry(
  caller: ResolvedActor,
  discordId: string,
  action: string,
  result: AuditResult,
  details?: unknown,
  targetId?: string,
): AuditEntryInput {
  return {
    actor: {
      discordId,
      role: caller.actor.role,
      memberId: caller.character?.id ?? null,
      name: caller.character?.name,
    },
    guildId: caller.guildId,
    source: AuditSource.DISCORD,
    action,
    targetId: targetId ?? null,
    payload: details,
    result,
  };
}

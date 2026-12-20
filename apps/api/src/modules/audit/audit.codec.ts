import type { AuditResult, AuditSource, GuildRole } from '@guild/shared/enums';
import type { AuditEntryView } from '@guild/shared/schemas';

/** The AuditEntry columns the codec reads. */
export interface AuditEntryRow {
  id: string;
  at: Date;
  actorDiscordId: string;
  actorName: string;
  actorRole: string;
  actorMemberId: string | null;
  guildId: string | null;
  source: string;
  action: string;
  targetId: string | null;
  payload: unknown;
  before: unknown;
  after: unknown;
  result: string;
}

/**
 * Turn an entry row into the object `/nhat-ky` shows.
 * @param row - Row read from Prisma
 * @param guildName - The entry's Guild name, null or absent for a Federation-level entry
 * @returns The contract-shaped entry
 */
export function toAuditEntryView(
  row: AuditEntryRow,
  guildName: string | null | undefined,
): AuditEntryView {
  return {
    id: row.id,
    at: row.at.toISOString(),
    actorDiscordId: row.actorDiscordId,
    actorName: row.actorName,
    // The database enums are kept in step with the shared ones; `verifyResponse` asserts it.
    actorRole: row.actorRole as GuildRole,
    actorMemberId: row.actorMemberId,
    guildId: row.guildId,
    guildName: guildName ?? null,
    source: row.source as AuditSource,
    action: row.action,
    targetId: row.targetId,
    payload: row.payload,
    before: row.before,
    after: row.after,
    result: row.result as AuditResult,
  } satisfies AuditEntryView;
}

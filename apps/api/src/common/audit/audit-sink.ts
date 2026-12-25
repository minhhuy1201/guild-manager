import type { AuditResult, AuditSource, GuildRole } from '@guild/shared/enums';
import type { AuditChange, GuildId } from '@guild/shared/schemas';

/** Who did the audited thing, as the entry keeps it. */
export interface AuditActor {
  discordId: string;
  /** The role held at that moment */
  role: GuildRole;
  memberId: string | null;
  /** Looked up by the writer when absent */
  name?: string | null;
}

/** One audit entry as a caller hands it over; the writer adds the time and the id. */
export interface AuditEntryInput {
  actor: AuditActor;
  /** Null for an action on the whole Federation */
  guildId: GuildId | null;
  source: AuditSource;
  /** Method and route, or the command or button name */
  action: string;
  targetId?: string | null;
  /** What was sent; the writer redacts it */
  payload?: unknown;
  /** Before and after of a member change or a Bond change */
  change?: AuditChange;
  result: AuditResult;
  /** When it happened; the writer reads its clock when absent. Two entries of one event share it. */
  at?: Date;
}

/**
 * Where the global interceptor and the exception filter hand entries to. An abstract class so it
 * doubles as the injection token: `common/` may not import the audit module, which provides the
 * implementation.
 */
export abstract class AuditSink {
  /**
   * Write one entry. Never rejects: a failed audit write must not fail the action it describes.
   * @param entry - What happened
   */
  abstract record(entry: AuditEntryInput): Promise<void>;
}

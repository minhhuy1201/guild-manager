import { z } from "zod";

import { AuditResult, AuditSource } from "../enums/audit.enum";
import { Capability } from "../enums/capability.enum";
import { GrantableCommand } from "../enums/grantable-command.enum";
import { GuildClass } from "../enums/guild-class.enum";
import { GuildRole } from "../enums/role.enum";
import { guildIdSchema } from "./guild.schema";
import { pageQuerySchema, pagedSchema, type Paged } from "./paged-list.schema";

/** Entries older than this many days are deleted by the daily reminder run. */
export const AUDIT_RETENTION_DAYS = 365;

/** Longest free-text filter the log accepts. */
const FILTER_TEXT_MAX = 100;

/** A day filter: empty for "no bound", otherwise `YYYY-MM-DD` read on the Vietnam calendar. */
const dayFilterSchema = z.union([z.literal(""), z.iso.date()]).default("");

/** Free-text filter; empty for "no filter". */
const textFilterSchema = z.string().trim().max(FILTER_TEXT_MAX).default("");

/** Query of `GET /audit`: paging and the four filters. Every filter defaults to "no filter". */
export const auditQuerySchema = pageQuerySchema.extend({
  /** Part of the doer's name or Discord ID */
  actor: textFilterSchema,
  /** Part of the action: a route, a command or a button name */
  action: textFilterSchema,
  /** First day, inclusive */
  from: dayFilterSchema,
  /** Last day, inclusive */
  to: dayFilterSchema,
  /** A Guild id; read for an Admin only, empty means every Guild */
  guildId: z.string().trim().max(FILTER_TEXT_MAX).default(""),
});

export type AuditQuery = z.infer<typeof auditQuerySchema>;

/** The member fields an audit entry keeps before and after a change. */
export const memberSnapshotSchema = z.object({
  name: z.string(),
  guildClass: z.enum(GuildClass),
  role: z.enum(GuildRole),
  capabilities: z.array(z.enum(Capability)),
  grantedCommands: z.array(z.enum(GrantableCommand)),
  discordId: z.string().nullable(),
  guildId: guildIdSchema,
});

export type MemberSnapshot = z.infer<typeof memberSnapshotSchema>;

/** A member change: `before` is null for a created member, `after` for a deleted one. */
export interface MemberChange {
  before: MemberSnapshot | null;
  after: MemberSnapshot | null;
}

/** A Bond change: the names of the members bonded with one member, ordered by name. */
export interface BondListChange {
  before: string[];
  after: string[];
}

/** What an entry can keep before and after. */
export type AuditChange = MemberChange | BondListChange;

/** One audit entry as `/nhat-ky` shows it. */
export const auditEntryViewSchema = z.object({
  id: z.string(),
  /** ISO instant */
  at: z.string(),
  actorDiscordId: z.string(),
  actorName: z.string(),
  /** The role the doer held at that moment */
  actorRole: z.enum(GuildRole),
  actorMemberId: z.string().nullable(),
  /** Null for a Federation-level action */
  guildId: guildIdSchema.nullable(),
  guildName: z.string().nullable(),
  source: z.enum(AuditSource),
  /** Route and method, or the command or button name */
  action: z.string(),
  targetId: z.string().nullable(),
  /** What was sent, with secrets removed and long values cut */
  payload: z.unknown(),
  before: z.unknown(),
  after: z.unknown(),
  result: z.enum(AuditResult),
});

export type AuditEntryView = z.infer<typeof auditEntryViewSchema>;

/** One page of the log, newest first. */
export const auditPageSchema = pagedSchema(auditEntryViewSchema);

export type AuditPage = Paged<AuditEntryView>;

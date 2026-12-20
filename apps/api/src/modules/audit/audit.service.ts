import { Injectable, Logger } from '@nestjs/common';
import {
  AUDIT_RETENTION_DAYS,
  auditPageSchema,
  type AuditPage,
  type AuditQuery,
  type GuildId,
} from '@guild/shared/schemas';
import { fromVnParts, shiftVnDate } from '@guild/shared/lib';

import {
  AuditSink,
  Clock,
  pageArgs,
  redactPayload,
  toPage,
  type AuditEntryInput,
} from '../../common';
import { verifyResponse } from '../../config';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { toAuditEntryView } from './audit.codec';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * The "Nhật ký": the only writer of `AuditEntry`, and its reader for `/nhat-ky`.
 *
 * `record` never throws. An audit line is a side effect of the action it describes, so a failing
 * database write there must leave that action standing; the failure is logged as an error instead.
 */
@Injectable()
export class AuditService extends AuditSink {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {
    super();
  }

  /**
   * Write one entry; secrets are removed and long values cut before it is stored.
   * @param entry - What happened
   */
  async record(entry: AuditEntryInput): Promise<void> {
    try {
      const name = await this.nameOf(entry);

      await this.prisma.auditEntry.create({
        data: {
          at: entry.at ?? this.clock.now(),
          actorDiscordId: entry.actor.discordId,
          actorName: name,
          actorRole: entry.actor.role,
          actorMemberId: entry.actor.memberId,
          guildId: entry.guildId,
          source: entry.source,
          action: entry.action,
          targetId: entry.targetId ?? null,
          payload: toJson(redactPayload(entry.payload)),
          before: toJson(entry.change?.before),
          after: toJson(entry.change?.after),
          result: entry.result,
        },
      });
    } catch (error) {
      this.logger.error(
        `Ghi nhật ký thất bại: ${entry.action}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * One page of the log, newest first.
   * @param guildId - The Guild to show; null shows every Guild and the Federation-level entries
   * @param query - Page, size and filters; its `guildId` is not read here, the caller decides it
   * @returns The page
   */
  async page(guildId: GuildId | null, query: AuditQuery): Promise<AuditPage> {
    const where = whereOf(guildId, query);
    const [rows, total, guilds] = await Promise.all([
      this.prisma.auditEntry.findMany({
        where,
        orderBy: [{ at: 'desc' }, { id: 'desc' }],
        ...pageArgs(query),
      }),
      this.prisma.auditEntry.count({ where }),
      this.prisma.guild.findMany({ select: { id: true, name: true } }),
    ]);
    const names = new Map(guilds.map((guild) => [guild.id, guild.name]));

    return verifyResponse(
      auditPageSchema,
      toPage(
        rows.map((row) =>
          toAuditEntryView(row, row.guildId ? names.get(row.guildId) : null),
        ),
        total,
        query,
      ),
    );
  }

  /**
   * Delete the entries older than the retention period.
   * @param now - The current moment
   * @returns How many entries were deleted
   */
  async sweep(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - AUDIT_RETENTION_DAYS * MS_PER_DAY);
    const { count } = await this.prisma.auditEntry.deleteMany({
      where: { at: { lt: cutoff } },
    });

    return count;
  }

  /**
   * The doer's name: the one handed over, else the member row's, else the Discord ID.
   * @param entry - The entry being written
   * @returns A name to store
   */
  private async nameOf(entry: AuditEntryInput): Promise<string> {
    if (entry.actor.name) return entry.actor.name;

    const member = await this.prisma.character.findUnique({
      where: { discordId: entry.actor.discordId },
      select: { name: true },
    });

    // No member row means a rescue admin: the Discord ID is all there is to call them by.
    return member?.name ?? entry.actor.discordId;
  }
}

/**
 * A JSON column value: absent becomes SQL NULL.
 * @param value - A value already made of JSON types
 * @returns What Prisma takes for a nullable JSON column
 */
function toJson(value: unknown): Prisma.InputJsonValue | undefined {
  return value === undefined ? undefined : (value as Prisma.InputJsonValue);
}

/**
 * The `where` of one page of the log.
 * @param guildId - The Guild to show, null for every one
 * @param query - The filters
 * @returns The Prisma filter
 */
function whereOf(
  guildId: GuildId | null,
  query: AuditQuery,
): Prisma.AuditEntryWhereInput {
  return {
    ...(guildId && { guildId }),
    ...(query.actor && {
      OR: [
        { actorName: { contains: query.actor, mode: 'insensitive' } },
        { actorDiscordId: { contains: query.actor } },
      ],
    }),
    ...(query.action && {
      action: { contains: query.action, mode: 'insensitive' },
    }),
    ...(query.from || query.to
      ? { at: { ...atFrom(query.from), ...beforeEndOf(query.to) } }
      : {}),
  };
}

/**
 * Parts of a `YYYY-MM-DD` day.
 * @param day - The day, validated by the query schema
 * @returns Year, month and day as numbers
 */
function partsOf(day: string): { year: number; month: number; day: number } {
  const [year, month, date] = day.split('-').map(Number);

  return { year, month, day: date };
}

/**
 * The lower bound of a day filter: the start of that Vietnam day.
 * @param from - `YYYY-MM-DD`, or empty for no bound
 * @returns A `gte` bound, or nothing
 */
function atFrom(from: string): { gte?: Date } {
  if (!from) return {};

  return { gte: fromVnParts({ ...partsOf(from), hour: 0, minute: 0 }) };
}

/**
 * The upper bound of a day filter: the start of the day after, so the whole last day counts.
 * @param to - `YYYY-MM-DD`, or empty for no bound
 * @returns An exclusive `lt` bound, or nothing
 */
function beforeEndOf(to: string): { lt?: Date } {
  if (!to) return {};

  const start = fromVnParts({ ...partsOf(to), hour: 0, minute: 0 });

  return { lt: shiftVnDate(start, 1, 0, 0) };
}

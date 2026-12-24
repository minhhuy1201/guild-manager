import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BotChannelPurpose } from '@guild/shared/enums';
import type { BattleSession, GuildId } from '@guild/shared/schemas';

import { Clock } from '../../common';
import type { Env } from '../../config';
import { AttendanceService } from '../attendance/attendance.public';
import { AuditService } from '../audit/audit.public';
import {
  BattleSessionsService,
  isDueForReminder,
  type ReminderScope,
} from '../battle-sessions/battle-sessions.public';
import { CharactersService } from '../characters/characters.public';
import { GuildsService } from '../guilds/guilds.public';
import { AdminAlertService } from './admin-alert.service';
import { BotChannelService } from './bot-channel.service';
import { missingChannelMessage } from './discord-config';
import { DiscordRestClient, isDiscordForbidden } from './discord-rest';
import { buildReminder, type DueSession } from './reminder';
import {
  reminderFailureText,
  reminderForbiddenText,
  reminderNoChannelText,
} from './reminder-alert';

/**
 * What one run did - the cron response body, and what `/nhac-diem-danh` reports back.
 *
 * A tagged union rather than `{ sent: boolean }`, because the two ways of posting nothing are not
 * the same event: `no-channel` is waiting on an admin, `nothing-due` is the ordinary quiet morning.
 */
export type ReminderOutcome =
  | {
      status: 'sent';
      /** Battle days the reminder covered */
      sessionCount: number;
      /** People who had to be reminded, each counted once however many days they are missing from */
      missingCount: number;
      /** Names of those with no Discord ID, who are named in the message but not pinged */
      unlinked: string[];
    }
  /** People are due a reminder, but the Guild has no "Bang chiến" channel picked. */
  | { status: 'no-channel' }
  /** Nothing in the scope is due, or everyone has already answered for what is. */
  | { status: 'nothing-due' };

/** One member and the battle days they have not answered for. */
interface MemberReminder {
  name: string;
  discordId: string | null;
  sessions: BattleSession[];
}

/**
 * Key identifying one person's answer for one battle day.
 *
 * `:` is safe as the separator: a Character id is a slug (`meo-beo-k7ma3x`) and a BattleSession id is
 * `gw-<guildId>-<YYYY-MM-DD>` or a cuid, so no two pairs can compose the same key.
 *
 * @param sessionId - Battle day the answer belongs to
 * @param characterId - Person who answered
 * @returns The composed key
 */
function answerKey(sessionId: string, characterId: string): string {
  return `${sessionId}:${characterId}`;
}

/**
 * Finds who still has not answered for a deadline due for a reminder, and pings them in the Guild's
 * battle channel.
 *
 * Both the cron endpoint and `/nhac-diem-danh` call `run`: a scheduled reminder and a hand-run one
 * must not be able to disagree about who is missing. They may differ only in which deadlines they
 * look at, and that is the explicit `scope` argument.
 */
@Injectable()
export class ReminderService {
  constructor(
    private readonly battleSessions: BattleSessionsService,
    private readonly attendance: AttendanceService,
    private readonly characters: CharactersService,
    private readonly alerts: AdminAlertService,
    private readonly channels: BotChannelService,
    private readonly rest: DiscordRestClient,
    private readonly clock: Clock,
    private readonly config: ConfigService<Env, true>,
    private readonly guilds: GuildsService,
    private readonly audit: AuditService,
  ) {}

  private readonly logger = new Logger(ReminderService.name);

  /**
   * The cron's run: `run('today')` for every Guild in turn, each posting in its own admin channel
   * when it threw or has no channel to remind in. A clean run stays silent.
   *
   * One Guild failing does not stop the next: every Guild runs, then the first error is rethrown so
   * Vercel still records the run as failed. `/nhac-diem-danh` keeps calling `run`: the admin
   * already reads the outcome in chat.
   *
   * @returns What each Guild's run did, by Guild id
   * @throws The error the first failing Guild's `run` threw, unchanged
   */
  async runScheduled(): Promise<Record<GuildId, ReminderOutcome>> {
    const outcomes: Record<GuildId, ReminderOutcome> = {};
    const failures: unknown[] = [];

    for (const guildId of await this.guilds.ids()) {
      try {
        outcomes[guildId] = await this.runGuildToday(guildId);
      } catch (error) {
        failures.push(error);
      }
    }

    await this.sweepAudit();

    if (failures.length > 0) throw failures[0];

    return outcomes;
  }

  /**
   * Delete the audit entries past the retention period, in the same daily run. A failure is logged
   * and never fails the reminders: they are the job, the cleanup rides along.
   */
  private async sweepAudit(): Promise<void> {
    try {
      const deleted = await this.audit.sweep(this.clock.now());
      if (deleted > 0) this.logger.log(`Nhật ký: xoá ${deleted} dòng quá hạn.`);
    } catch (error) {
      this.logger.error(
        'Xoá nhật ký quá hạn thất bại',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * One Guild's daily run, with its alerts to that Guild's own admin channel.
   * @param guildId - The Guild to remind
   * @returns What the run did
   * @throws The error `run` threw, unchanged, after the alert was posted
   */
  private async runGuildToday(guildId: GuildId): Promise<ReminderOutcome> {
    let outcome: ReminderOutcome;
    try {
      outcome = await this.run(guildId, 'today');
    } catch (error) {
      await this.alerts.post(guildId, () => ({
        content: isDiscordForbidden(error)
          ? reminderForbiddenText()
          : reminderFailureText(),
      }));
      throw error;
    }

    if (outcome.status === 'no-channel') {
      await this.alerts.post(guildId, () => ({
        content: reminderNoChannelText(),
      }));
    }

    return outcome;
  }

  /**
   * Post one reminder in the Guild's battle channel, pinging every member who has not answered for a
   * due day.
   *
   * Silence is a normal outcome, not a failure: no deadline in the scope is due, or everyone has
   * already answered for the ones that are.
   *
   * @param guildId - The Guild whose members are reminded about its own battle days
   * @param scope - Which deadlines to look at: `today` for the daily rule, `week` for every open one
   * @returns What the run did
   * @throws DiscordApiError when Discord rejects any of the messages. Nothing is resent: a second
   *   run pings again those an earlier message already reached
   */
  async run(guildId: GuildId, scope: ReminderScope): Promise<ReminderOutcome> {
    const now = this.clock.now();
    const sessions = await this.battleSessions.listByWeek(guildId);
    const dueSessions = sessions.filter((session) =>
      isDueForReminder(
        new Date(session.deadline),
        session.isAttendanceClosed,
        now,
        scope,
      ),
    );

    if (dueSessions.length === 0) return { status: 'nothing-due' };

    const [members, records] = await Promise.all([
      this.characters.listRowsInGuild(guildId),
      // Not `getRecords()`, which would derive the week a second time - and materialising it writes.
      // The whole week, not just `dueSessions`: narrowing what is read is a separate change.
      this.attendance.getRecordsForSessions(
        guildId,
        sessions.map((session) => session.id),
      ),
    ]);

    // A record existing is the whole test: answering "Không" is answering. The set holds the pair
    // and nothing else, so `isPresent` cannot creep into that rule.
    const answered = new Set(
      records.map((record) => answerKey(record.sessionId, record.characterId)),
    );

    const reminders: MemberReminder[] = members
      .map((member) => ({
        name: member.name,
        discordId: member.discordId,
        sessions: dueSessions.filter(
          (session) => !answered.has(answerKey(session.id, member.id)),
        ),
      }))
      .filter((reminder) => reminder.sessions.length > 0);

    if (reminders.length === 0) return { status: 'nothing-due' };

    // Looked up only now, so a Guild with nothing to remind is never told its channel is missing.
    const { channelId, guildName } = await this.channels.find(
      guildId,
      BotChannelPurpose.BANG_CHIEN,
    );

    if (!channelId) {
      this.logger.warn(
        missingChannelMessage(guildName, BotChannelPurpose.BANG_CHIEN),
      );

      return { status: 'no-channel' };
    }

    const due: DueSession[] = dueSessions
      .map((session) => ({
        session,
        missing: reminders.filter((reminder) =>
          reminder.sessions.includes(session),
        ),
      }))
      .filter((day) => day.missing.length > 0);
    const messages = buildReminder(
      due,
      this.config.get('WEB_ORIGIN', { infer: true }),
      guildId,
    );

    for (const message of messages) {
      await this.rest.postMessage(channelId, message);
    }

    return {
      status: 'sent',
      sessionCount: due.length,
      missingCount: reminders.length,
      unlinked: reminders
        .filter((reminder) => reminder.discordId === null)
        .map((reminder) => reminder.name),
    };
  }
}

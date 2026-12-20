import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  fromVnParts,
  guildWarDeadline,
  isWithinDeadlineCap,
} from '@guild/shared/lib';
import {
  DEADLINE_CAP_MESSAGE,
  GUILD_WAR_DEADLINE_LABEL,
  weekSchema,
} from '@guild/shared/schemas';
import type {
  BattleSession,
  CreateBattleSessionInput,
  GuildId,
  UpdateBattleSessionInput,
  Week,
} from '@guild/shared/schemas';

import { Clock } from '../../common';
import { verifyResponse } from '../../config';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { toBattleSession, type SessionRow } from './battle-sessions.codec';
import {
  canReopenAttendance,
  formatSessionLabel,
  getActiveWeek,
  getEditableWeeks,
  guildWarDateTime,
  guildWarMatchCount,
  guildWarSessionId,
  isSameWeek,
  parseWeekStart,
  weekStartOf,
  type ScheduledWeek,
  type WeekAnchor,
} from './session-schedule';

/**
 * Shown when reopening a day whose deadline has already passed.
 *
 * Names the admin's own way through, because it is the one that still works: the deadline is the
 * rule, and an admin marking on someone's behalf has never been bound by it.
 */
const DEADLINE_ALREADY_PASSED =
  'Hạn điểm danh của ngày này đã qua nên mở lại cũng không nhận thêm câu trả lời. ' +
  'Sửa hộ thành viên trong bảng điểm danh.';

/** Shown for a battle day that does not exist in the active Guild. */
const SESSION_NOT_FOUND = 'Không tìm thấy ngày đánh.';

/** Shown when an admin edits or deletes a battle whose battle time has passed. */
const BATTLE_ALREADY_FOUGHT =
  'Trận này đã đánh xong nên không sửa hay xoá được.';

/** Shown when a battle time is set to a moment that has already passed. */
const BATTLE_TIME_IN_PAST =
  'Giờ đánh đã qua. Chọn giờ đánh ở phía trước để còn sửa được.';

/** What must be read alongside each session to build the entity. */
const SESSION_INCLUDE = {
  _count: { select: { attendanceRecords: true, formationMatches: true } },
} as const;

/**
 * The shared filter + ordering clause for every "sessions of a week" query, so the returned order
 * cannot differ between read paths.
 * @param guildId - The Guild whose schedule is read
 * @param weekStart - Monday marker of the week to read
 * @returns The `where` and `orderBy` for `battleSession.findMany`
 */
const weekSessionQuery = (guildId: GuildId, weekStart: WeekAnchor) =>
  ({
    where: { guildId, weekStart },
    orderBy: { dateTime: 'asc' },
  }) as const;

/** A session in the week, label built, without attendance/formation counts. */
export interface ScheduledSession {
  id: string;
  label: string;
  dateTime: Date;
  isGuildWar: boolean;
  matchCount: number;
  opponent: string | null;
}

/** Which started battle days one page reads. */
export interface StartedPageFilter {
  skip: number;
  take: number;
  /** Part of the opponent's name, any case; null for every opponent. */
  opponent: string | null;
  /** null for both Guild Wars and Scrims. */
  isGuildWar: boolean | null;
  /** The only days that may appear; null for no limit, empty for an empty page. */
  onlyIds: string[] | null;
}

/** One page of started battle days and how many there are across every page. */
export interface StartedPage {
  items: ScheduledSession[];
  total: number;
}

const SCHEDULED_SELECT = {
  id: true,
  dateTime: true,
  isGuildWar: true,
  matchCount: true,
  opponent: true,
} as const;

/**
 * Build a scheduled session from its row.
 * @param row - The columns of `SCHEDULED_SELECT`
 * @returns The session with its label built
 */
function toScheduledSession(
  row: Omit<ScheduledSession, 'label'>,
): ScheduledSession {
  return {
    id: row.id,
    label: formatSessionLabel(row.dateTime, row.isGuildWar),
    dateTime: row.dateTime,
    isGuildWar: row.isGuildWar,
    matchCount: row.matchCount,
    opponent: row.opponent,
  };
}

/** What the leave coverage rule needs from a session; the public shape leaves the closing moments out. */
export interface CoverageSessionRow {
  id: string;
  dateTime: Date;
  deadline: Date;
  attendanceClosedAt: Date | null;
}

const COVERAGE_SELECT = {
  id: true,
  dateTime: true,
  deadline: true,
  attendanceClosedAt: true,
} as const;

/**
 * Midnight Vietnam time at the start of a `YYYY-MM-DD` day.
 * @param day - Validated calendar day
 * @param offsetDays - Whole days to add; Date.UTC rolls month ends over
 * @returns The UTC instant
 */
function vnMidnight(day: string, offsetDays: number): Date {
  const [year, month, date] = day.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, date + offsetDays));

  return fromVnParts({
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: 0,
    minute: 0,
  });
}

/**
 * Owns the schedule's lifecycle: generates the Guild War for the open and next week, and serves
 * scrim CRUD to admins. Other modules (attendance, team builder) read the schedule through this
 * service rather than querying the table.
 *
 * Every Guild has its own schedule. Each method touching rows takes the Guild first, and a day of
 * another Guild reads as missing (404), never as forbidden, so its existence does not leak. The week
 * rules take no Guild: both Guilds share them.
 */
@Injectable()
export class BattleSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  /**
   * Monday marker of the open attendance week.
   * Returns a typed marker rather than an ISO string: comparing weeks is `isSameWeek`'s job, not a
   * string comparison at the call site.
   * @returns Monday 00:00 Vietnam time
   */
  getActiveWeek(): WeekAnchor {
    return getActiveWeek(this.clock.now()).weekStart;
  }

  /**
   * The open attendance week.
   * Separate from `getEditableWeeks` because every signed-in user needs this one to read the
   * attendance screen, while the schedulable weeks are an admin's business.
   * @returns The week attendance is currently open for
   */
  getCurrentWeek(): Week {
    return toWeekResponse(getActiveWeek(this.clock.now()), true);
  }

  /**
   * The weeks an admin may schedule: the open week and the next one.
   * @returns Two weeks, the open one first
   */
  getEditableWeeks(): Week[] {
    return getEditableWeeks(this.clock.now()).map((week, index) =>
      toWeekResponse(week, index === 0),
    );
  }

  /**
   * Sessions of one week, ordered by battle time.
   * The open and next week are guaranteed to have their Guild War; past weeks return only what is
   * stored.
   * @param guildId - The Guild whose schedule is read
   * @param weekStart - ISO marker of the week to view. Omitted = the open week; a mid-week marker resolves to that week's Monday
   * @returns Sessions ordered by battle time
   * @throws RangeError when `weekStart` is not a valid instant - the HTTP boundary blocks it in the DTO, so this only happens on in-process calls
   */
  async listByWeek(
    guildId: GuildId,
    weekStart?: string,
  ): Promise<BattleSession[]> {
    const now = this.clock.now();
    const target = parseWeekStart(weekStart, now);

    const rows = await this.prisma.battleSession.findMany({
      ...weekSessionQuery(guildId, target),
      include: SESSION_INCLUDE,
    });

    const fresh = await this.reconcileGuildWar(guildId, target, now, rows);

    return fresh.map((row) => toBattleSession(row, now));
  }

  /**
   * Ensure the week holds every system-generated session (currently the Guild War).
   * A week outside the schedulable range is a no-op, so callers may call unconditionally.
   * @param guildId - The Guild whose week is materialised
   * @param week - Monday marker of the week to materialise
   * @returns A promise resolving once the week is ready to read
   */
  async ensureWeekMaterialized(
    guildId: GuildId,
    week: WeekAnchor,
  ): Promise<void> {
    if (!this.isEditableWeek(week, this.clock.now())) return;

    const stored = await this.prisma.battleSession.findUnique({
      where: { id: guildWarSessionId(guildId, week) },
      select: { deadline: true, matchCount: true },
    });

    if (this.isGuildWarCurrent(stored, week)) return;

    await this.ensureGuildWar(guildId, week);
  }

  /**
   * Bring the week's Guild War row in line with the rules the system owns, writing only when it is
   * actually missing or stale. Reads the week again after a write: `SESSION_INCLUDE` carries counts
   * only the database can produce.
   * @param guildId - The Guild whose week was read
   * @param week - Monday 00:00 marker of the week
   * @param now - Current moment
   * @param rows - Sessions of the week as just read
   * @returns The rows to build the response from
   */
  private async reconcileGuildWar(
    guildId: GuildId,
    week: WeekAnchor,
    now: Date,
    rows: SessionRow[],
  ): Promise<SessionRow[]> {
    if (!this.isEditableWeek(week, now)) return rows;

    const id = guildWarSessionId(guildId, week);
    const stored = rows.find((row) => row.id === id);

    if (this.isGuildWarCurrent(stored ?? null, week)) return rows;

    await this.ensureGuildWar(guildId, week);

    return this.prisma.battleSession.findMany({
      ...weekSessionQuery(guildId, week),
      include: SESSION_INCLUDE,
    });
  }

  /**
   * Whether the stored Guild War row already matches what the system owns.
   * `dateTime` is deliberately not compared: an admin may move the battle time, and `ensureGuildWar`
   * has never rewritten it.
   * @param row - The stored Guild War row of the week, null when there is none
   * @param week - Monday 00:00 marker of the week
   * @returns true when nothing needs writing
   */
  private isGuildWarCurrent(
    row: { deadline: Date; matchCount: number } | null,
    week: WeekAnchor,
  ): boolean {
    if (!row) return false;

    // `.getTime()`: `guildWarDeadline` builds a new Date on every call, so comparing the references
    // would always report a mismatch and the write would never actually disappear.
    return (
      row.deadline.getTime() === guildWarDeadline(week).getTime() &&
      row.matchCount === guildWarMatchCount(week)
    );
  }

  /**
   * Sessions of one week, ordered by battle time, labels built.
   * Does not generate sessions - call `ensureWeekMaterialized` first if needed.
   * @param guildId - The Guild whose schedule is read
   * @param week - Monday marker of the week to read
   * @returns Sessions ordered by battle time
   */
  async readWeekSessions(
    guildId: GuildId,
    week: WeekAnchor,
  ): Promise<ScheduledSession[]> {
    const rows = await this.prisma.battleSession.findMany({
      ...weekSessionQuery(guildId, week),
      select: SCHEDULED_SELECT,
    });

    return rows.map(toScheduledSession);
  }

  /**
   * Battle days whose battle time has come, newest first.
   * @param guildId - The Guild whose schedule is read
   * @param since - Earliest battle time to include, null for every started day
   * @returns Sessions with labels built, latest battle first
   */
  async readStartedSessions(
    guildId: GuildId,
    since: Date | null,
  ): Promise<ScheduledSession[]> {
    const now = this.clock.now();
    const rows = await this.prisma.battleSession.findMany({
      where: {
        guildId,
        dateTime: since ? { gte: since, lte: now } : { lte: now },
      },
      orderBy: { dateTime: 'desc' },
      select: SCHEDULED_SELECT,
    });

    return rows.map(toScheduledSession);
  }

  /**
   * One page of the battle days whose battle time has come, newest first, with how many match.
   * @param guildId - The Guild whose schedule is read
   * @param filter - The rows to skip and take, and the filters; a null filter does not narrow
   * @returns The page's sessions with labels built, and the total after filtering
   */
  async readStartedPage(
    guildId: GuildId,
    filter: StartedPageFilter,
  ): Promise<StartedPage> {
    if (filter.onlyIds?.length === 0) return { items: [], total: 0 };

    const where = {
      guildId,
      dateTime: { lte: this.clock.now() },
      ...(filter.opponent === null
        ? {}
        : {
            opponent: {
              contains: filter.opponent,
              mode: 'insensitive' as const,
            },
          }),
      ...(filter.isGuildWar === null ? {} : { isGuildWar: filter.isGuildWar }),
      ...(filter.onlyIds === null ? {} : { id: { in: filter.onlyIds } }),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.battleSession.findMany({
        where,
        // id breaks a tie on dateTime, so a day never shows on two pages or on none.
        orderBy: [{ dateTime: 'desc' }, { id: 'desc' }],
        skip: filter.skip,
        take: filter.take,
        select: SCHEDULED_SELECT,
      }),
      this.prisma.battleSession.count({ where }),
    ]);

    return { items: rows.map(toScheduledSession), total };
  }

  /**
   * Sessions by id, carrying what the leave coverage rule needs.
   * @param guildId - The Guild the sessions must belong to
   * @param ids - Session ids; unknown ids and ids of another Guild are simply absent
   * @returns One row per found session
   */
  async readCoverageByIds(
    guildId: GuildId,
    ids: string[],
  ): Promise<CoverageSessionRow[]> {
    return this.prisma.battleSession.findMany({
      where: { guildId, id: { in: ids } },
      select: COVERAGE_SELECT,
    });
  }

  /**
   * Sessions of one Guild whose battle falls on a Vietnam day in [startDate, endDate].
   * @param guildId - The Guild whose schedule is read
   * @param startDate - First day, `YYYY-MM-DD`
   * @param endDate - Last day, `YYYY-MM-DD`
   * @returns Matching sessions, earliest first
   */
  async readCoverageInRange(
    guildId: GuildId,
    startDate: string,
    endDate: string,
  ): Promise<CoverageSessionRow[]> {
    return this.prisma.battleSession.findMany({
      where: {
        guildId,
        dateTime: { gte: vnMidnight(startDate, 0), lt: vnMidnight(endDate, 1) },
      },
      orderBy: { dateTime: 'asc' },
      select: COVERAGE_SELECT,
    });
  }

  /**
   * Weeks that still hold schedule data, newest first.
   * Rows in the database are always Monday markers (every write path goes through `weekStartOf`),
   * but they are rebuilt through `weekStartOf` anyway - it is the only valid constructor, and it is
   * the identity on an already-correct marker.
   * @param guildId - The Guild whose schedule is read
   * @returns Monday markers, newest first
   */
  async listWeekAnchors(guildId: GuildId): Promise<WeekAnchor[]> {
    const rows = await this.prisma.battleSession.findMany({
      where: { guildId },
      distinct: ['weekStart'],
      select: { weekStart: true },
      orderBy: { weekStart: 'desc' },
    });

    return rows.map((row) => weekStartOf(row.weekStart));
  }

  /**
   * Read one session by id.
   * @param guildId - The Guild the session must belong to
   * @param id - Id of the session
   * @returns The session, or null when it does not exist in that Guild
   */
  async findById(guildId: GuildId, id: string): Promise<BattleSession | null> {
    const now = this.clock.now();
    const row = await this.prisma.battleSession.findUnique({
      where: { id, guildId },
      include: SESSION_INCLUDE,
    });

    return row ? toBattleSession(row, now) : null;
  }

  /**
   * Close attendance for a day, because its line-up has just been announced in Discord.
   *
   * Written only when the day is still open: re-announcing keeps the first moment, which is the one
   * that matches the roster the guild was first shown. `updateMany` rather than `update` for the
   * same reason - the `attendanceClosedAt: null` filter makes "only if still open" the database's
   * decision, not a read the caller races against.
   *
   * @param guildId - The Guild the session must belong to; a day of another Guild is left alone
   * @param id - Id of the session to close
   * @returns A promise resolving once attendance is closed
   */
  async closeAttendance(guildId: GuildId, id: string): Promise<void> {
    await this.prisma.battleSession.updateMany({
      where: { id, guildId, attendanceClosedAt: null },
      data: { attendanceClosedAt: this.clock.now() },
    });
  }

  /**
   * Reopen a day an announcement closed, so members can answer again.
   *
   * The way back from an announcement sent too early. A day that is already open is returned
   * untouched rather than refused: the caller asked for it to be open, and it is.
   *
   * No editable-week check, unlike `update` and `remove`: a deadline is never later than 11:00 on
   * the battle day, so every session of a past week fails the rule below already, and a second
   * guard saying the same thing in other words could only ever drift from it.
   *
   * @param guildId - The active Guild
   * @param id - Id of the session to reopen
   * @returns The session, attendance open again
   * @throws NotFoundException when the session does not exist in the active Guild
   * @throws BadRequestException when its deadline has passed, which reopening cannot undo
   */
  async reopenAttendance(guildId: GuildId, id: string): Promise<BattleSession> {
    const now = this.clock.now();
    const current = await this.prisma.battleSession.findUnique({
      where: { id, guildId },
      include: SESSION_INCLUDE,
    });
    if (!current) throw new NotFoundException(SESSION_NOT_FOUND);
    if (current.attendanceClosedAt === null) {
      return toBattleSession(current, now);
    }
    if (
      !canReopenAttendance(current.deadline, current.attendanceClosedAt, now)
    ) {
      throw new BadRequestException(DEADLINE_ALREADY_PASSED);
    }

    const updated = await this.prisma.battleSession.update({
      where: { id },
      data: { attendanceClosedAt: null },
      include: SESSION_INCLUDE,
    });

    return toBattleSession(updated, now);
  }

  /**
   * Create a scrim in the active Guild. Guild Wars cannot be created - the system generates those.
   * @param guildId - The active Guild, whose schedule gets the scrim
   * @param input - Battle time, deadline and opponent guild name
   * @returns The created session
   * @throws BadRequestException when the session falls outside the schedulable weeks or the deadline exceeds the 11:00 cap on the battle day
   */
  async create(
    guildId: GuildId,
    input: CreateBattleSessionInput,
  ): Promise<BattleSession> {
    const now = this.clock.now();
    const dateTime = new Date(input.dateTime);
    const deadline = new Date(input.deadline);

    this.assertEditableWeek(weekStartOf(dateTime), now);
    this.assertNotFought(dateTime, now, BATTLE_TIME_IN_PAST);
    this.assertDeadlineWithinCap(deadline, dateTime);

    const created = await this.prisma.battleSession.create({
      data: {
        guildId,
        dateTime,
        deadline,
        matchCount: input.matchCount,
        opponent: normalizeOpponent(input.opponent),
        isGuildWar: false,
        weekStart: weekStartOf(dateTime),
      },
      include: SESSION_INCLUDE,
    });

    return toBattleSession(created, now);
  }

  /**
   * Edit a session. Moving the battle time into another week updates the `weekStart` of both the
   * session and its formations in one transaction.
   *
   * A Guild War's deadline is owned by the system: sending one is an error, and the stored value is
   * always recomputed from the week containing the session.
   * @param guildId - The active Guild
   * @param id - Id of the session to edit
   * @param input - Fields to change
   * @returns The updated session
   * @throws NotFoundException when the session does not exist in the active Guild
   * @throws BadRequestException when the week is not schedulable, the battle was already fought, the deadline exceeds the cap, or an opponent/deadline is set on a Guild War
   */
  async update(
    guildId: GuildId,
    id: string,
    input: UpdateBattleSessionInput,
  ): Promise<BattleSession> {
    const now = this.clock.now();
    const current = await this.prisma.battleSession.findUnique({
      where: { id, guildId },
      include: SESSION_INCLUDE,
    });
    if (!current) throw new NotFoundException(SESSION_NOT_FOUND);

    this.assertEditableWeek(weekStartOf(current.weekStart), now);
    this.assertNotFought(current.dateTime, now);

    const opponent =
      input.opponent === undefined
        ? current.opponent
        : normalizeOpponent(input.opponent);
    if (current.isGuildWar && opponent !== null) {
      throw new BadRequestException('Trận Bang Chiến không có đối thủ.');
    }
    if (current.isGuildWar && input.deadline !== undefined) {
      throw new BadRequestException(
        `Hạn chót của trận Bang Chiến cố định ${GUILD_WAR_DEADLINE_LABEL}, không sửa được.`,
      );
    }
    if (current.isGuildWar && input.matchCount !== undefined) {
      throw new BadRequestException(
        'Số trận của Bang Chiến do hệ thống tính theo tuần, không sửa được.',
      );
    }

    const dateTime = input.dateTime
      ? new Date(input.dateTime)
      : current.dateTime;
    const weekStart = weekStartOf(dateTime);

    this.assertEditableWeek(weekStart, now);
    if (input.dateTime) {
      this.assertNotFought(dateTime, now, BATTLE_TIME_IN_PAST);
    }

    // Guild War: the system recomputes it from the week now containing the session, even if the
    // session was just moved. Scrim: merge the incoming values with the stored row.
    let deadline = guildWarDeadline(weekStart);

    if (!current.isGuildWar) {
      deadline = input.deadline ? new Date(input.deadline) : current.deadline;
      this.assertDeadlineWithinCap(deadline, dateTime);
    }

    // A Guild War's match count follows the week it now sits in, exactly like its deadline.
    const matchCount = current.isGuildWar
      ? guildWarMatchCount(weekStart)
      : (input.matchCount ?? current.matchCount);

    // One transaction, not two statements: between them the day would claim one match while still
    // holding two formations - the very state `saveFormation` refuses.
    const updated = await this.prisma.$transaction(async (tx) => {
      if (matchCount < current.matchCount) {
        await tx.formationMatch.deleteMany({
          where: { sessionId: id, matchIndex: { gt: matchCount } },
        });
      }

      return tx.battleSession.update({
        where: { id },
        data: { dateTime, deadline, opponent, weekStart, matchCount },
        include: SESSION_INCLUDE,
      });
    });

    return toBattleSession(updated, now);
  }

  /**
   * Delete a scrim. Its attendance and formations go with it (cascade).
   * @param guildId - The active Guild
   * @param id - Id of the session to delete
   * @returns A promise resolving once it is deleted
   * @throws NotFoundException when the session does not exist in the active Guild
   * @throws BadRequestException when it is a Guild War, belongs to a past week or was already fought
   */
  async remove(guildId: GuildId, id: string): Promise<void> {
    const now = this.clock.now();
    const current = await this.prisma.battleSession.findUnique({
      where: { id, guildId },
    });
    if (!current) throw new NotFoundException(SESSION_NOT_FOUND);
    if (current.isGuildWar) {
      throw new BadRequestException('Không thể xoá trận Bang Chiến.');
    }

    this.assertEditableWeek(weekStartOf(current.weekStart), now);
    this.assertNotFought(current.dateTime, now);

    await this.prisma.battleSession.delete({ where: { id } });
  }

  /**
   * Ensure a Guild's week has its Guild War. Idempotent thanks to the deterministic id.
   * @param guildId - The Guild playing the Guild War
   * @param weekStart - Monday 00:00 marker of the week
   * @returns A promise resolving once the session exists
   */
  private async ensureGuildWar(
    guildId: GuildId,
    weekStart: WeekAnchor,
  ): Promise<void> {
    const id = guildWarSessionId(guildId, weekStart);
    const dateTime = guildWarDateTime(weekStart);
    const matchCount = guildWarMatchCount(weekStart);

    await this.prisma.battleSession.upsert({
      where: { id },
      create: {
        id,
        guildId,
        weekStart,
        dateTime,
        deadline: guildWarDeadline(weekStart),
        matchCount,
        isGuildWar: true,
      },
      // The battle time is left alone - an admin may have moved it. The deadline and the match
      // count are the opposite: the system owns both, so a legacy row breaking either rule
      // corrects itself.
      update: { deadline: guildWarDeadline(weekStart), matchCount },
    });
  }

  /**
   * Whether this week is within the range admins may schedule.
   * @param weekStart - Monday 00:00 marker of the week
   * @param now - Current moment
   * @returns true for the open week or the next one
   */
  private isEditableWeek(weekStart: WeekAnchor, now: Date): boolean {
    return getEditableWeeks(now).some((week) =>
      isSameWeek(week.weekStart, weekStart),
    );
  }

  /**
   * Reject an operation on a week outside the schedulable range.
   * @param weekStart - Monday marker of the week
   * @param now - Current moment
   * @returns Nothing when valid
   * @throws BadRequestException when the week is past or too far ahead
   */
  private assertEditableWeek(weekStart: WeekAnchor, now: Date): void {
    if (!this.isEditableWeek(weekStart, now)) {
      throw new BadRequestException(
        'Chỉ thiết lập được lịch của tuần này và tuần sau.',
      );
    }
  }

  /**
   * Reject a change to a battle whose battle time has passed: attendance, line-ups and the
   * announcement already belong to a battle that was played.
   * @param dateTime - Stored battle time
   * @param now - Current moment
   * @param message - Error text; defaults to the one for changing a fought battle
   * @returns Nothing when the battle is still to come
   * @throws BadRequestException when the battle time is not after `now`
   */
  private assertNotFought(
    dateTime: Date,
    now: Date,
    message: string = BATTLE_ALREADY_FOUGHT,
  ): void {
    if (dateTime.getTime() <= now.getTime()) {
      throw new BadRequestException(message);
    }
  }

  /**
   * Reject a deadline beyond the cap: 11:00 on the battle day, and never later than the battle.
   * @param deadline - Attendance deadline
   * @param dateTime - Battle time
   * @returns Nothing when valid
   * @throws BadRequestException when the deadline is past the cap
   */
  private assertDeadlineWithinCap(deadline: Date, dateTime: Date): void {
    if (!isWithinDeadlineCap(deadline, dateTime)) {
      throw new BadRequestException(DEADLINE_CAP_MESSAGE);
    }
  }
}

/**
 * Normalise the opponent guild name: trim both ends, an empty string means none.
 * @param value - The submitted value (undefined = unchanged)
 * @returns The normalised name, or null
 */
function normalizeOpponent(value: string | null | undefined): string | null {
  const trimmed = value?.trim();

  return trimmed ? trimmed : null;
}

/**
 * Turn a scheduled week into the object returned to the client.
 * @param week - Week computed by `session-schedule`
 * @param isActive - Whether this is the open attendance week
 * @returns The contract-shaped week, times as ISO strings
 */
function toWeekResponse(week: ScheduledWeek, isActive: boolean): Week {
  return verifyResponse(weekSchema, {
    weekStart: week.weekStart.toISOString(),
    weekEnd: week.weekEnd.toISOString(),
    isActive,
  } satisfies Week);
}

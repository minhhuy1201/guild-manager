import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GuildRole, PovRemovalReason } from '@guild/shared/enums';
import type { GuildClass } from '@guild/shared/enums';
import { formatPovMatchLabel, youtubeEmbedUrl } from '@guild/shared/lib';
import type {
  PovClosedLabel,
  PovDayDetail,
  PovDaysPage,
  PovDaysQuery,
  PovInsight,
  PovMinePage,
  PovMineQuery,
  PovOpenResult,
  PovRow,
  PovSubmit,
  SessionKindFilter,
} from '@guild/shared/schemas';
import { povDaysPageSchema, povMinePageSchema } from '@guild/shared/schemas';

import {
  assertNever,
  Clock,
  type CurrentMember,
  pageArgs,
  toPage,
} from '../../common';
import { verifyResponse } from '../../config';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  BattleSessionsService,
  type ScheduledSession,
} from '../battle-sessions/battle-sessions.public';
import { CharactersService } from '../characters/characters.public';
import { TeamBuilderService } from '../team-builder/team-builder.public';
import {
  povLabel,
  toPovDayDetail,
  toPovDaySummary,
  toPovInsight,
  toPovOpened,
  toPovRow,
} from './pov.codec';

/** Most choices Discord accepts in one autocomplete answer. */
const RECENT_MATCH_LIMIT = 25;

/** How far back the `/pov` match picker reaches. */
const RECENT_MATCH_DAYS = 14;

/** Milliseconds in a day. */
const DAY_MS = 24 * 60 * 60 * 1000;

/** Prisma error code for a unique constraint violation. */
const UNIQUE_VIOLATION = 'P2002';

/** Loads the battle day beside a POV: the codec builds the match label from it. */
const WITH_DAY = {
  battleSession: {
    select: { dateTime: true, isGuildWar: true, matchCount: true },
  },
} as const;

const NOT_A_MEMBER =
  'Chỉ thành viên hiện tại của guild mới dùng được chức năng này.';
const SESSION_NOT_FOUND = 'Không tìm thấy ngày đánh.';
const MATCH_OUT_OF_RANGE = 'Ngày đánh này không có trận đó.';
const MATCH_NOT_STARTED = 'Trận chưa bắt đầu, chưa nộp được POV.';
const DAY_NOT_STARTED = 'Ngày đánh này chưa bắt đầu.';
const POV_NOT_FOUND = 'Không tìm thấy POV.';
const INSIGHT_FORBIDDEN =
  'Chỉ người nộp POV hoặc Admin mới xem được Insight của POV này.';
const DELETE_FORBIDDEN = 'Chỉ người nộp POV mới xoá được POV này.';
const HIDE_FORBIDDEN = 'Chỉ Admin mới ẩn hoặc hiện lại được POV.';
const SUBMIT_RACE =
  'Bạn vừa nộp một POV khác cho trận này cùng lúc. Thử nộp lại.';

/** One match in the `/pov` picker. */
export interface PovMatchChoice {
  sessionId: string;
  matchIndex: number;
  /** "GW 13/12 · trận 2" */
  label: string;
}

/**
 * Owns every POV rule: who may submit for which match, what each caller may see, and when opening
 * a POV logs a view. Knows nothing of Discord; the bot and the web both call in here.
 */
@Injectable()
export class PovService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly battleSessions: BattleSessionsService,
    private readonly characters: CharactersService,
    private readonly teamBuilder: TeamBuilderService,
    private readonly clock: Clock,
  ) {}

  /**
   * Submit a POV for a started match. The submitter's earlier visible POV for that match, if any,
   * becomes REPLACED in the same transaction, so the new one starts its Insight from zero.
   * @param member - The submitter
   * @param input - Match and link, already validated by `povSubmitSchema`
   * @returns The new POV
   * @throws ForbiddenException when the submitter no longer has a member row
   * @throws NotFoundException when the battle day does not exist
   * @throws BadRequestException when the match is outside the day or has not started
   * @throws ConflictException when a second submission for the same match commits first
   */
  async submit(member: CurrentMember, input: PovSubmit): Promise<PovRow> {
    const now = this.clock.now();
    const [character, session] = await Promise.all([
      this.characters.findById(member.memberId),
      this.battleSessions.findById(input.sessionId),
    ]);

    if (!character) throw new ForbiddenException(NOT_A_MEMBER);
    if (!session) throw new NotFoundException(SESSION_NOT_FOUND);
    if (input.matchIndex < 1 || input.matchIndex > session.matchCount) {
      throw new BadRequestException(MATCH_OUT_OF_RANGE);
    }
    if (new Date(session.dateTime) > now) {
      throw new BadRequestException(MATCH_NOT_STARTED);
    }

    const team = await this.teamBuilder.teamOf(
      session.id,
      input.matchIndex,
      character.id,
    );
    const match = {
      battleSessionId: session.id,
      matchIndex: input.matchIndex,
      submitterId: character.id,
    };

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        await tx.pov.updateMany({
          where: { ...match, removedAt: null },
          data: { removedAt: now, removedReason: PovRemovalReason.REPLACED },
        });

        return tx.pov.create({
          include: WITH_DAY,
          data: {
            ...match,
            submitterName: character.name,
            // The profile column holds the shared enum's values (prisma-enum-sync.spec.ts).
            guildClass: character.guildClass as GuildClass,
            teamNumber: team?.teamNumber ?? null,
            teamName: team?.teamName ?? null,
            url: input.url,
            submittedAt: now,
          },
        });
      });

      return toPovRow(created, member.memberId);
    } catch (error) {
      // Two submissions for the same match at once: both saw no visible POV, and the partial unique
      // index rejected the second insert. The first one stands.
      if (isUniqueViolation(error)) throw new ConflictException(SUBMIT_RACE);

      throw error;
    }
  }

  /**
   * The matches the `/pov` picker offers: started within the last two weeks, newest first.
   * @param query - What the member has typed so far; empty matches everything
   * @returns At most 25 matches
   */
  async recentMatches(query: string): Promise<PovMatchChoice[]> {
    const since = new Date(
      this.clock.now().getTime() - RECENT_MATCH_DAYS * DAY_MS,
    );
    const sessions = await this.battleSessions.readStartedSessions(since);
    const needle = normalise(query);

    return sessions
      .flatMap(matchChoicesOf)
      .filter((choice) => normalise(searchTextOf(choice)).includes(needle))
      .slice(0, RECENT_MATCH_LIMIT);
  }

  /**
   * One page of the started battle days, newest first, each with how many visible POVs the caller
   * may see. Only the page's days are counted. `hasPov` keeps the days with a POV the caller may
   * see, so a member's count and filter agree.
   * @param member - The caller
   * @param query - The page, its size and the filters
   * @returns The page of days with their total
   */
  async listDays(
    member: CurrentMember,
    query: PovDaysQuery,
  ): Promise<PovDaysPage> {
    const onlyIds = query.hasPov ? await this.sessionIdsWithPov(member) : null;
    const { items: sessions, total } =
      await this.battleSessions.readStartedPage({
        ...pageArgs(query),
        opponent: query.q || null,
        isGuildWar: toIsGuildWar(query.kind),
        onlyIds,
      });
    const counts = await this.povCountsOf(
      member,
      sessions.map((session) => session.id),
    );
    const countBySession = new Map(
      counts.map((row) => [row.battleSessionId, row._count._all]),
    );
    const items = sessions.map((session) =>
      toPovDaySummary(session, countBySession.get(session.id) ?? 0),
    );

    return verifyResponse(povDaysPageSchema, toPage(items, total, query));
  }

  /**
   * One started battle day's POVs, grouped by match. A member sees only visible, unhidden POVs; an
   * Admin sees every POV with its label.
   * @param member - The caller
   * @param sessionId - The battle day
   * @returns The day with its POVs, without links
   * @throws NotFoundException when the day does not exist
   * @throws BadRequestException when the day has not started
   */
  async listDay(
    member: CurrentMember,
    sessionId: string,
  ): Promise<PovDayDetail> {
    const session = await this.battleSessions.findById(sessionId);

    if (!session) throw new NotFoundException(SESSION_NOT_FOUND);

    const dateTime = new Date(session.dateTime);
    if (dateTime > this.clock.now()) {
      throw new BadRequestException(DAY_NOT_STARTED);
    }

    const rows = await this.prisma.pov.findMany({
      where: {
        battleSessionId: sessionId,
        ...(isAdmin(member) ? {} : { removedAt: null, hiddenAt: null }),
      },
      orderBy: { submittedAt: 'asc' },
      include: WITH_DAY,
    });

    return toPovDayDetail({ ...session, dateTime }, rows, member.memberId);
  }

  /**
   * Open a POV. A member gets the link only for a visible, unhidden POV; an Admin gets it whatever
   * its state. Every opening that returns the link logs one POV view, so the log has no gaps.
   * @param member - The caller
   * @param povId - The POV
   * @returns The link and player URL, or why there is none
   * @throws NotFoundException when the POV does not exist
   * @throws ForbiddenException when the caller no longer has a member row
   */
  async open(member: CurrentMember, povId: string): Promise<PovOpenResult> {
    const pov = await this.prisma.pov.findUnique({
      where: { id: povId },
      include: WITH_DAY,
    });

    if (!pov) throw new NotFoundException(POV_NOT_FOUND);

    const label = povLabel(pov);
    if (label !== 'VISIBLE' && !isAdmin(member)) {
      return this.closedResult(label, pov);
    }

    const viewer = await this.characters.findById(member.memberId);
    if (!viewer) throw new ForbiddenException(NOT_A_MEMBER);

    await this.prisma.povView.create({
      data: {
        povId: pov.id,
        viewerId: viewer.id,
        viewerName: viewer.name,
        viewedAt: this.clock.now(),
      },
    });

    return toPovOpened(pov, pov.url, youtubeEmbedUrl(pov.url), member.memberId);
  }

  /**
   * Who viewed a POV: one line per viewer, with how often and when last. A replaced or deleted POV
   * keeps its log, so an old Discord message still reads.
   * @param member - The caller
   * @param povId - The POV
   * @returns The Insight, latest viewer first
   * @throws NotFoundException when the POV does not exist
   * @throws ForbiddenException unless the caller submitted the POV or is an Admin
   */
  async insight(member: CurrentMember, povId: string): Promise<PovInsight> {
    const pov = await this.prisma.pov.findUnique({
      where: { id: povId },
      select: { id: true, submitterId: true },
    });

    if (!pov) throw new NotFoundException(POV_NOT_FOUND);
    if (!isAdmin(member) && pov.submitterId !== member.memberId) {
      throw new ForbiddenException(INSIGHT_FORBIDDEN);
    }

    const views = await this.prisma.povView.findMany({
      where: { povId: pov.id },
      orderBy: { viewedAt: 'desc' },
      select: { viewerId: true, viewerName: true, viewedAt: true },
    });

    return toPovInsight(pov.id, views);
  }

  /**
   * One page of the caller's own POVs across every battle day, newest first. A POV an Admin hid
   * stays in the list with its label, so its submitter can still delete it; replaced and deleted
   * ones do not.
   * @param member - The caller
   * @param query - The page, its size and the kind of battle day
   * @returns The page of the caller's current POVs, without links, with their total
   */
  async listMine(
    member: CurrentMember,
    query: PovMineQuery,
  ): Promise<PovMinePage> {
    const isGuildWar = toIsGuildWar(query.kind);
    const where = {
      submitterId: member.memberId,
      removedAt: null,
      ...(isGuildWar === null ? {} : { battleSession: { isGuildWar } }),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.pov.findMany({
        where,
        // id breaks a tie on submittedAt, so a row never shows on two pages or on none.
        orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        ...pageArgs(query),
        include: WITH_DAY,
      }),
      this.prisma.pov.count({ where }),
    ]);
    const items = rows.map((row) => toPovRow(row, member.memberId));

    return verifyResponse(povMinePageSchema, toPage(items, total, query));
  }

  /**
   * Delete the caller's own POV (soft: the row and its view log stay). Hidden POVs may be deleted
   * too. Submitting again afterwards creates a new POV whose Insight starts from zero.
   * @param member - The caller
   * @param povId - The POV
   * @throws NotFoundException when the POV does not exist or is already replaced or deleted
   * @throws ForbiddenException unless the caller submitted the POV
   */
  async remove(member: CurrentMember, povId: string): Promise<void> {
    const pov = await this.prisma.pov.findUnique({ where: { id: povId } });

    if (!pov || pov.removedAt) throw new NotFoundException(POV_NOT_FOUND);
    if (pov.submitterId !== member.memberId) {
      throw new ForbiddenException(DELETE_FORBIDDEN);
    }

    // Guarded on removedAt: a re-submit that replaced this POV since the read must stay REPLACED.
    const { count } = await this.prisma.pov.updateMany({
      where: { id: pov.id, removedAt: null },
      data: {
        removedAt: this.clock.now(),
        removedReason: PovRemovalReason.DELETED,
      },
    });

    if (count === 0) throw new NotFoundException(POV_NOT_FOUND);
  }

  /**
   * Hide a POV from members, or show it again. Only an Admin may. Showing it again clears who hid it.
   * @param member - The caller
   * @param povId - The POV
   * @param hidden - true to hide, false to show again
   * @returns The POV as the Admin now sees it
   * @throws ForbiddenException unless the caller is an Admin
   * @throws NotFoundException when the POV does not exist
   */
  async setHidden(
    member: CurrentMember,
    povId: string,
    hidden: boolean,
  ): Promise<PovRow> {
    if (!isAdmin(member)) throw new ForbiddenException(HIDE_FORBIDDEN);

    const pov = await this.prisma.pov.findUnique({
      where: { id: povId },
      include: WITH_DAY,
    });

    if (!pov) throw new NotFoundException(POV_NOT_FOUND);
    // Already in the requested state: keep the original hiddenAt and hiddenById.
    if (hidden === (pov.hiddenAt !== null)) {
      return toPovRow(pov, member.memberId);
    }

    const updated = await this.prisma.pov.update({
      where: { id: pov.id },
      include: WITH_DAY,
      data: hidden
        ? { hiddenAt: this.clock.now(), hiddenById: member.memberId }
        : { hiddenAt: null, hiddenById: null },
    });

    return toPovRow(updated, member.memberId);
  }

  /**
   * How many POVs the caller may see on each of the given days.
   * @param member - The caller
   * @param sessionIds - The days to count
   * @returns One row per day that has any
   */
  private povCountsOf(member: CurrentMember, sessionIds: string[]) {
    return this.prisma.pov.groupBy({
      by: ['battleSessionId'],
      where: {
        battleSessionId: { in: sessionIds },
        removedAt: null,
        ...(isAdmin(member) ? {} : { hiddenAt: null }),
      },
      _count: { _all: true },
    });
  }

  /**
   * The days with at least one POV the caller may see: a member does not count a hidden POV, an
   * Admin does.
   * @param member - The caller
   * @returns The battle day ids
   */
  private async sessionIdsWithPov(member: CurrentMember): Promise<string[]> {
    const days = await this.prisma.pov.groupBy({
      by: ['battleSessionId'],
      where: {
        removedAt: null,
        ...(isAdmin(member) ? {} : { hiddenAt: null }),
      },
    });

    return days.map((day) => day.battleSessionId);
  }

  /**
   * What a member is told about a POV they may not open.
   * @param label - The POV's state, anything but VISIBLE
   * @param pov - The POV
   * @returns The state, and for a replaced POV the submitter's visible one for that match
   */
  private async closedResult(
    label: PovClosedLabel,
    pov: {
      battleSessionId: string;
      matchIndex: number;
      submitterId: string | null;
    },
  ): Promise<PovOpenResult> {
    if (label !== 'REPLACED') return { status: label };
    if (pov.submitterId === null)
      return { status: 'REPLACED', currentPovId: null };

    const current = await this.prisma.pov.findFirst({
      where: {
        battleSessionId: pov.battleSessionId,
        matchIndex: pov.matchIndex,
        submitterId: pov.submitterId,
        removedAt: null,
      },
      select: { id: true },
    });

    return { status: 'REPLACED', currentPovId: current?.id ?? null };
  }
}

/**
 * The `isGuildWar` value a kind filter stands for.
 * @param kind - The filter
 * @returns true for Guild War, false for Scrim, null for both
 */
function toIsGuildWar(kind: SessionKindFilter): boolean | null {
  switch (kind) {
    case 'all':
      return null;
    case 'gw':
      return true;
    case 'scrim':
      return false;
    default:
      return assertNever(kind, 'Loại buổi lọc ngoài dự kiến');
  }
}

/**
 * Whether the caller sees every POV whatever its state.
 * @param member - The caller
 * @returns true for an Admin
 */
function isAdmin(member: CurrentMember): boolean {
  return member.role === GuildRole.ADMIN;
}

/**
 * One choice per match of a battle day, the later match first.
 * @param session - The battle day
 * @returns Its matches as picker choices
 */
function matchChoicesOf(session: ScheduledSession): PovMatchChoice[] {
  return Array.from({ length: session.matchCount }, (_unused, index) => {
    const matchIndex = session.matchCount - index;

    return {
      sessionId: session.id,
      matchIndex,
      label: formatPovMatchLabel(session, matchIndex),
    };
  });
}

/**
 * What the picker filter searches. A one-match day's label omits the match number, so it is added
 * back here: typing "trận 1" still finds that day.
 * @param choice - A picker choice
 * @returns The label followed by the match number
 */
function searchTextOf(choice: PovMatchChoice): string {
  return `${choice.label} trận ${choice.matchIndex}`;
}

/**
 * Text as compared by the picker filter: trimmed, case-folded, one Unicode form for Vietnamese marks.
 * @param text - Raw text
 * @returns The comparable form
 */
function normalise(text: string): string {
  return text.normalize('NFC').trim().toLocaleLowerCase('vi');
}

/**
 * Whether this error is a Prisma unique constraint violation.
 * @param error - The caught error
 * @returns true for P2002
 */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === UNIQUE_VIOLATION
  );
}

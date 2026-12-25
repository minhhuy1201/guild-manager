import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Capability, GuildRole, PovRemovalReason } from '@guild/shared/enums';
import type { GuildClass } from '@guild/shared/enums';
import { can, formatPovMatchLabel, youtubeEmbedUrl } from '@guild/shared/lib';
import type {
  GuildId,
  PovClosedLabel,
  PovDayDetail,
  PovDaysPage,
  PovDaysQuery,
  PovMatchChoice,
  PovMinePage,
  PovMineQuery,
  PovOpenResult,
  PovRow,
  PovSubmit,
  SessionKindFilter,
} from '@guild/shared/schemas';
import {
  povDaysPageSchema,
  povMatchChoiceSchema,
  povMinePageSchema,
  povOpenResultSchema,
} from '@guild/shared/schemas';

import {
  assertNever,
  Clock,
  type CurrentMember,
  pageArgs,
  toPage,
} from '../../common';
import { verifyResponse } from '../../config';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { isUniqueViolation } from '../../infrastructure/prisma/is-unique-violation';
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
  toPovOpened,
  toPovRow,
} from './pov.codec';

/** Most choices Discord accepts in one autocomplete answer. */
const RECENT_MATCH_LIMIT = 25;

/** How far back the `/pov` match picker reaches. */
const RECENT_MATCH_DAYS = 14;

/** Milliseconds in a day. */
const DAY_MS = 24 * 60 * 60 * 1000;

/** Loads the battle day beside a POV: the codec builds the match label from it. */
const WITH_DAY = {
  battleSession: {
    select: { dateTime: true, isGuildWar: true, matchCount: true },
  },
} as const;

const NOT_A_MEMBER =
  'Chỉ thành viên hiện tại của guild mới dùng được chức năng này.';
const OTHER_GUILD_CHARACTER =
  'Nhân vật của bạn không thuộc bang này, không nộp được POV.';
const SESSION_NOT_FOUND = 'Không tìm thấy ngày đánh.';
const MATCH_OUT_OF_RANGE = 'Ngày đánh này không có trận đó.';
const MATCH_NOT_STARTED = 'Trận chưa bắt đầu, chưa nộp được POV.';
const DAY_NOT_STARTED = 'Ngày đánh này chưa bắt đầu.';
const POV_NOT_FOUND = 'Không tìm thấy POV.';
const DELETE_FORBIDDEN = 'Chỉ người nộp POV mới xoá được POV này.';
const POV_NOT_GRANTED = 'Bạn chưa được cấp quyền xem POV.';
const SUBMIT_RACE =
  'Bạn vừa nộp một POV khác cho trận này cùng lúc. Thử nộp lại.';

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
   * becomes REPLACED in the same transaction.
   * @param guildId - The active Guild; a battle day of another Guild reads as missing
   * @param member - The submitter
   * @param input - Match and link, already validated by `povSubmitSchema`
   * @returns The new POV
   * @throws ForbiddenException when the submitter no longer has a member row, or their character is
   * not in the active Guild
   * @throws NotFoundException when the battle day does not exist in the active Guild
   * @throws BadRequestException when the match is outside the day or has not started
   * @throws ConflictException when a second submission for the same match commits first
   */
  async submit(
    guildId: GuildId,
    member: CurrentMember,
    input: PovSubmit,
  ): Promise<PovRow> {
    const now = this.clock.now();
    const [character, session] = await Promise.all([
      this.characters.findById(member.memberId),
      this.battleSessions.findById(guildId, input.sessionId),
    ]);

    if (!character) throw new ForbiddenException(NOT_A_MEMBER);
    // An Admin may act in any Guild; their character and the day it writes to must still share one.
    if (character.guildId !== guildId) {
      throw new ForbiddenException(OTHER_GUILD_CHARACTER);
    }
    if (!session) throw new NotFoundException(SESSION_NOT_FOUND);
    if (input.matchIndex < 1 || input.matchIndex > session.matchCount) {
      throw new BadRequestException(MATCH_OUT_OF_RANGE);
    }
    if (new Date(session.dateTime) > now) {
      throw new BadRequestException(MATCH_NOT_STARTED);
    }

    const team = await this.teamBuilder.teamOf(
      guildId,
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
   * @param guildId - The Guild whose battle days are offered
   * @param query - What the member has typed so far; empty matches everything
   * @returns At most 25 matches
   */
  async recentMatches(
    guildId: GuildId,
    query: string,
  ): Promise<PovMatchChoice[]> {
    const since = new Date(
      this.clock.now().getTime() - RECENT_MATCH_DAYS * DAY_MS,
    );
    const sessions = await this.battleSessions.readStartedSessions(
      guildId,
      since,
    );
    const needle = normalise(query);

    const choices = sessions
      .flatMap(matchChoicesOf)
      .filter((choice) => normalise(searchTextOf(choice)).includes(needle))
      .slice(0, RECENT_MATCH_LIMIT);

    return verifyResponse(povMatchChoiceSchema.array(), choices);
  }

  /**
   * One page of the started battle days, newest first, each with how many visible POVs the caller
   * may see. Only the page's days are counted. `hasPov` keeps the days with a POV the caller may
   * see, so a member's count and filter agree.
   * @param guildId - The active Guild
   * @param member - The caller
   * @param query - The page, its size and the filters
   * @returns The page of days with their total
   * @throws ForbiddenException unless the caller holds the POV Capability
   */
  async listDays(
    guildId: GuildId,
    member: CurrentMember,
    query: PovDaysQuery,
  ): Promise<PovDaysPage> {
    assertCanViewPov(member);

    const onlyIds = query.hasPov ? await this.sessionIdsWithPov(guildId) : null;
    const { items: sessions, total } =
      await this.battleSessions.readStartedPage(guildId, {
        ...pageArgs(query),
        opponent: query.q || null,
        isGuildWar: toIsGuildWar(query.kind),
        onlyIds,
      });
    const counts = await this.povCountsOf(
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
   * One started battle day's POVs, grouped by match, every POV with its label.
   * @param guildId - The active Guild; a battle day of another Guild reads as missing
   * @param member - The caller
   * @param sessionId - The battle day
   * @returns The day with its POVs, without links
   * @throws ForbiddenException unless the caller holds the POV Capability
   * @throws NotFoundException when the day does not exist
   * @throws BadRequestException when the day has not started
   */
  async listDay(
    guildId: GuildId,
    member: CurrentMember,
    sessionId: string,
  ): Promise<PovDayDetail> {
    assertCanViewPov(member);

    const session = await this.battleSessions.findById(guildId, sessionId);

    if (!session) throw new NotFoundException(SESSION_NOT_FOUND);

    const dateTime = new Date(session.dateTime);
    if (dateTime > this.clock.now()) {
      throw new BadRequestException(DAY_NOT_STARTED);
    }

    const rows = await this.prisma.pov.findMany({
      where: { battleSessionId: sessionId },
      orderBy: { submittedAt: 'asc' },
      include: WITH_DAY,
    });

    return toPovDayDetail({ ...session, dateTime }, rows, member.memberId);
  }

  /**
   * Open a POV. Someone with the POV Capability gets the link whatever its state; the submitter
   * gets it for their own visible POV; anyone else is told they have no access, and nothing about the
   * POV. Every opening that returns the link logs one POV view, so the log has no gaps.
   * @param guildId - The active Guild
   * @param member - The caller
   * @param povId - The POV
   * @returns The link and player URL, or why there is none; for an Admin, the POV's Guild when it
   * is not the active one
   * @throws NotFoundException when the POV does not exist in the active Guild, unless an Admin asks
   * for a POV of another Guild
   * @throws ForbiddenException when the caller no longer has a member row
   */
  async open(
    guildId: GuildId,
    member: CurrentMember,
    povId: string,
  ): Promise<PovOpenResult> {
    const pov = await this.prisma.pov.findFirst({
      where: inGuild(guildId, povId),
      include: WITH_DAY,
    });

    if (!pov) return this.otherGuildResult(member, povId);

    const canViewAny = can(member, Capability.POV);
    if (!canViewAny && pov.submitterId !== member.memberId) {
      return { status: 'NO_ACCESS' };
    }

    const label = povLabel(pov);
    if (label !== 'VISIBLE' && !canViewAny) {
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
   * One page of the caller's own POVs across every battle day, newest first. A hidden POV
   * stays in the list with its label, so its submitter can still delete it; replaced and deleted
   * ones do not. Only the active Guild's battle days count: a POV submitted before the member
   * changed Guild stays with the Guild it was submitted in.
   * @param guildId - The active Guild
   * @param member - The caller
   * @param query - The page, its size and the kind of battle day
   * @returns The page of the caller's current POVs, without links, with their total
   */
  async listMine(
    guildId: GuildId,
    member: CurrentMember,
    query: PovMineQuery,
  ): Promise<PovMinePage> {
    const isGuildWar = toIsGuildWar(query.kind);
    const where = {
      submitterId: member.memberId,
      removedAt: null,
      battleSession:
        isGuildWar === null ? { guildId } : { guildId, isGuildWar },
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
   * too. Submitting again afterwards creates a new POV.
   * @param guildId - The active Guild; a POV of another Guild's battle day reads as missing
   * @param member - The caller
   * @param povId - The POV
   * @throws NotFoundException when the POV does not exist in the active Guild or is already
   *   replaced or deleted
   * @throws ForbiddenException unless the caller submitted the POV
   */
  async remove(
    guildId: GuildId,
    member: CurrentMember,
    povId: string,
  ): Promise<void> {
    const pov = await this.prisma.pov.findFirst({
      where: inGuild(guildId, povId),
    });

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
   * Hide a POV from members, or show it again. Needs the POV Capability. Showing it again clears who hid it.
   * @param guildId - The active Guild; a POV of another Guild's battle day reads as missing
   * @param member - The caller
   * @param povId - The POV
   * @param hidden - true to hide, false to show again
   * @returns The POV as the caller now sees it
   * @throws ForbiddenException unless the caller holds the POV Capability
   * @throws NotFoundException when the POV does not exist in the active Guild
   */
  async setHidden(
    guildId: GuildId,
    member: CurrentMember,
    povId: string,
    hidden: boolean,
  ): Promise<PovRow> {
    assertCanViewPov(member);

    const pov = await this.prisma.pov.findFirst({
      where: inGuild(guildId, povId),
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
   * How many current POVs, hidden ones included, each of the given days has.
   * @param sessionIds - The days to count
   * @returns One row per day that has any
   */
  private povCountsOf(sessionIds: string[]) {
    return this.prisma.pov.groupBy({
      by: ['battleSessionId'],
      where: {
        battleSessionId: { in: sessionIds },
        removedAt: null,
      },
      _count: { _all: true },
    });
  }

  /**
   * The Guild's days with at least one current POV, hidden ones included.
   * @param guildId - The Guild whose days are read
   * @returns The battle day ids
   */
  private async sessionIdsWithPov(guildId: GuildId): Promise<string[]> {
    const days = await this.prisma.pov.groupBy({
      by: ['battleSessionId'],
      where: { removedAt: null, battleSession: { guildId } },
    });

    return days.map((day) => day.battleSessionId);
  }

  /**
   * Point an Admin, who manages every Guild, to the Guild of a POV the active one does not hold.
   * @param member - The caller
   * @param povId - The POV
   * @returns The Guild to switch to
   * @throws NotFoundException for anyone else, so the POV's existence stays hidden, and for an id
   * no Guild holds
   */
  private async otherGuildResult(
    member: CurrentMember,
    povId: string,
  ): Promise<PovOpenResult> {
    if (member.role !== GuildRole.ADMIN) {
      throw new NotFoundException(POV_NOT_FOUND);
    }

    const elsewhere = await this.prisma.pov.findUnique({
      where: { id: povId },
      select: { battleSession: { select: { guildId: true } } },
    });
    if (!elsewhere) throw new NotFoundException(POV_NOT_FOUND);

    return verifyResponse(povOpenResultSchema, {
      status: 'OTHER_GUILD',
      guildId: elsewhere.battleSession.guildId,
    } satisfies PovOpenResult);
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
 * Where-clause for one POV read by id: a POV has no Guild column and belongs to its battle day's
 * Guild, so a POV of another Guild matches nothing.
 * @param guildId - The active Guild
 * @param povId - The POV
 * @returns The Prisma filter
 */
function inGuild(guildId: GuildId, povId: string) {
  return { id: povId, battleSession: { guildId } };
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
 * Refuse a caller without the POV Capability (Admin always has it).
 * @param member - The caller
 * @throws ForbiddenException unless the caller holds the POV Capability
 */
function assertCanViewPov(member: CurrentMember): void {
  if (!can(member, Capability.POV))
    throw new ForbiddenException(POV_NOT_GRANTED);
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

"use client";

import { useEffect, useMemo } from "react";
import type { Character, Guest, SessionFormation } from "@guild/shared/schemas";

import type { RosterFilter } from "@/lib/roster-filter";
import { toGuestCandidates, toMemberCandidates } from "../lib/guest-candidates";
import { FORMATION } from "../lib/mock-formation";
import {
  countByGuildClass,
  selectPoolCharacters,
  type GuildClassCount,
  type PoolCandidate,
} from "../lib/pool";
import {
  buildPrefill,
  isPrefillShowing,
  type PrefillResult,
} from "../lib/prefill";
import {
  presentCharacterIds,
  selectPresentCharacters,
  type AttendanceRecordLike,
} from "../lib/session-pool";
import { useFormationStore } from "../store/formation-store";
import { usePoolFilterStore } from "../store/pool-filter-store";
import type { Assignment, MatchDraft } from "../types/formation";

/** The pool before the admin's filters, which is what the class chips count. */
const NO_FILTER: RosterFilter = { search: "", guildClasses: [] };

/** Who can still be placed into the open match, and what the banner proposes. */
export interface FormationPoolState {
  /** Characters still available to place, already filtered */
  pool: PoolCandidate[];
  /** Members left to place per guild class, ignoring the filters */
  classCounts: GuildClassCount[];
  /** Every Member and Guest, by occupant id, for rendering a placed card */
  occupantsById: Map<string, PoolCandidate>;
  /** Placed members who have since said they are not coming; a Guest never is */
  absentIds: Set<string>;
  /** Members placed in the other match of the same day */
  otherMatchIds: Set<string>;
  /** Line-up filled into a day that had none, null once it is edited or saved */
  prefill: PrefillResult | null;
  /** Occupant ids that may stand in the open day: attending Members, plus every Guest on a scrim */
  eligibleIds: Set<string>;
}

/**
 * Everything about "who can go into this match": the pool itself, the people
 * already placed elsewhere, and the proposal that fills an untouched day.
 * The pool is never stored — it recomputes on render, so it cannot drift out of
 * step with the assignment it is derived from.
 * @param sessions - Battles of the week, ordered by battle time
 * @param activeSessionId - Battle whose tab is open, null when there is none
 * @param editable - Whether the open battle still accepts edits
 * @param characters - Full guild roster from the server
 * @param guests - The Guild's Guests, undefined while they load
 * @param records - Attendance records of the open week
 * @param assignment - Assignment currently shown for the open match
 * @param matches - Every match of the open day
 * @param activeMatchIndex - Which of those matches is open
 * @param seedFrom - Draft handler that fills a day having no draft of its own
 * @returns The filtered pool plus the marks the cards need
 */
export function useFormationPool(
  sessions: SessionFormation[],
  activeSessionId: string | null,
  editable: boolean,
  characters: Character[],
  guests: Guest[] | undefined,
  records: AttendanceRecordLike[],
  assignment: Assignment,
  matches: MatchDraft[],
  activeMatchIndex: number,
  seedFrom: (proposal: MatchDraft[]) => void
): FormationPoolState {
  const search = usePoolFilterStore((state) => state.search);
  const guildClasses = usePoolFilterStore((state) => state.guildClasses);
  const drafts = useFormationStore((state) => state.drafts);

  const presentIds = useMemo(
    () =>
      activeSessionId
        ? presentCharacterIds(records, activeSessionId)
        : new Set<string>(),
    [records, activeSessionId]
  );

  const memberCandidates = useMemo(
    () => toMemberCandidates(characters),
    [characters]
  );

  const guestCandidates = useMemo(
    () => toGuestCandidates(guests ?? []),
    [guests]
  );

  const activeSession = sessions.find(
    (session) => session.sessionId === activeSessionId
  );
  const isGuildWar = Boolean(activeSession?.isGuildWar);

  // Guests do not attend, so a scrim day offers all of them; a Guild War day offers none.
  const candidates = useMemo(() => {
    const present = selectPresentCharacters(memberCandidates, presentIds);
    return isGuildWar ? present : [...present, ...guestCandidates];
  }, [memberCandidates, presentIds, guestCandidates, isGuildWar]);

  const eligibleIds = useMemo(
    () => new Set(candidates.map((candidate) => candidate.id)),
    [candidates]
  );

  const pool = useMemo(
    () => selectPoolCharacters(candidates, assignment, { search, guildClasses }),
    [candidates, assignment, search, guildClasses]
  );

  // Counted before the filters: a chip exists to pick a filter, so it has to say how many are
  // left of its class whatever is filtered right now.
  const classCounts = useMemo(
    () => countByGuildClass(selectPoolCharacters(candidates, assignment, NO_FILTER)),
    [candidates, assignment]
  );

  const occupantsById = useMemo(
    () =>
      new Map(
        [...memberCandidates, ...guestCandidates].map((candidate) => [
          candidate.id,
          candidate,
        ])
      ),
    [memberCandidates, guestCandidates]
  );

  // Placed members who have since said they are not coming. A Guest never attends, so never is.
  const absentIds = useMemo(() => {
    const absent = new Set<string>();

    for (const occupantId of Object.values(assignment)) {
      if (!occupantId || eligibleIds.has(occupantId)) continue;
      if (occupantsById.get(occupantId)?.isGuest) continue;
      absent.add(occupantId);
    }

    return absent;
  }, [assignment, eligibleIds, occupantsById]);

  // Who is placed in the other match, so their pool card can say so.
  const otherMatchIds = useMemo(() => {
    const ids = new Set<string>();

    matches.forEach((match, index) => {
      if (index === activeMatchIndex) return;
      for (const characterId of Object.values(match.assignment)) {
        if (characterId) ids.add(characterId);
      }
    });

    return ids;
  }, [matches, activeMatchIndex]);

  const hasSaved = Boolean(
    activeSession &&
      activeSession.matches.some(
        (match) =>
          Object.keys(match.slots).length > 0 ||
          Object.keys(match.notes).length > 0
      )
  );
  const activeDraft = activeSessionId ? drafts[activeSessionId] : undefined;

  // What this day would be filled from. Computed whether or not the draft
  // already exists, because the banner has to keep naming the source after the
  // fill; the effect below is what decides whether anything gets written.
  const proposal = useMemo(() => {
    if (!activeSessionId || !editable || hasSaved) return null;
    // Wait for the Guests: filling from a list that lacks them would drop them for good.
    if (guests === undefined && !isGuildWar) return null;

    return buildPrefill(
      sessions,
      activeSessionId,
      eligibleIds,
      FORMATION.slots
    );
  }, [sessions, activeSessionId, eligibleIds, editable, hasSaved, guests, isGuildWar]);

  useEffect(() => {
    // Whether the proposal may land is `seedFrom`'s call, not this hook's.
    // `activeDraft` is read for the other half of the question — *when* to
    // offer again: discarding a draft empties the day, and that is the one
    // event after which an untouched day should be filled a second time.
    if (!proposal || activeDraft) return;
    // A fresh day starts with one match; match 2 is an explicit button press.
    seedFrom([{ assignment: proposal.assignment, notes: proposal.notes }]);
  }, [proposal, activeDraft, seedFrom]);

  // The banner stands while the day still shows what was filled in.
  const standing = isPrefillShowing(
    activeSessionId ? drafts[activeSessionId] : undefined,
    proposal
  );

  return {
    pool,
    classCounts,
    occupantsById,
    absentIds,
    otherMatchIds,
    prefill: standing ? proposal : null,
    eligibleIds,
  };
}

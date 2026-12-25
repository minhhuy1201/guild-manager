import type { QueryKey } from "@tanstack/react-query";

import { attendanceKeys } from "@/features/attendance/api/attendance-keys";
import { bondKeys } from "@/features/bonds/api/bonds-keys";
import { classSurveyKeys } from "@/features/class-survey/api/class-survey-keys";
import { catRaceKeys } from "@/features/cat-race/api/cat-race-keys";
import { guildKeys } from "@/features/guilds/api/guilds-keys";
import { povKeys } from "@/features/pov/api/pov-keys";
import { memberKeys } from "@/features/members/api/members-keys";
import { settingsKeys } from "@/features/settings/api/battle-sessions-keys";
import { tacticKeys } from "@/features/tactics/api/tactics-keys";
import { teamBuilderKeys } from "@/features/team-builder/api/team-builder-keys";

/**
 * Every data topic a write can make stale.
 * The single source of topic names: `CacheTopic` derives from it, so adding a topic without declaring
 * its dependents is a compile error.
 */
export const CACHE_TOPICS = [
  "roster",
  "schedule",
  "attendance",
  "leave",
  "auto-attend",
  "bond",
  "attendance-window",
  "formation",
  "tactic",
  "cat-race",
  "class-survey",
  "pov",
  "guild-discord",
] as const;

/** A kind of data a write can make stale. */
export type CacheTopic = (typeof CACHE_TOPICS)[number];

/**
 * Which query keys must be invalidated when a topic is written. Reads like a domain sentence:
 * "change the schedule and the schedule, the attendance and the formations all go stale".
 *
 * This is the only place in the app allowed to import another feature's key factory: "which data makes
 * which data stale" is cross-feature knowledge that no single feature owns.
 *
 * The values are thunks rather than prebuilt arrays, so a key factory only runs at invalidation time —
 * module load order does not matter.
 */
export const CACHE_DEPENDENTS: Record<CacheTopic, () => QueryKey[]> = {
  /**
   * The attendance table and the team builder both list characters; missing one leaves the screens
   * inconsistent until a page reload.
   */
  roster: () => [
    memberKeys.all,
    attendanceKeys.characters(),
    attendanceKeys.records(),
    teamBuilderKeys.all,
    // Removing a member drops them from every cat race roster.
    catRaceKeys.all,
    // The Class outlook lists every member with their current class.
    classSurveyKeys.all,
    // A Bond shows the other member's name and class, and hides once they leave the Guild.
    bondKeys.all,
  ],
  /**
   * The attendance table changes column count and the team builder changes tab count, so missing one
   * leaves the two screens inconsistent until a page reload.
   */
  schedule: () => [
    settingsKeys.all,
    attendanceKeys.sessions(),
    attendanceKeys.records(),
    teamBuilderKeys.all,
  ],
  /** Marking one cell only changes records; the columns and the character list are untouched. */
  attendance: () => [attendanceKeys.records()],
  /**
   * Filing a leave clears answers and line-up slots; cancelling one turns "Không (nghỉ)" cells back
   * into unanswered ones. Both change what the grid and the formations show.
   */
  leave: () => [
    attendanceKeys.leaves(),
    attendanceKeys.records(),
    teamBuilderKeys.all,
  ],
  /**
   * Turning Auto-attend on or off turns open "chưa phản hồi" cells into "Có" and back, so the grid
   * and the team builder's pool of present members both change.
   */
  "auto-attend": () => [
    attendanceKeys.autoAttend(),
    attendanceKeys.records(),
    teamBuilderKeys.all,
  ],
  /** Declaring or removing a Bond changes the pairs only. */
  bond: () => [bondKeys.all],
  /**
   * A day closing must lock the column — its deadline passing, or an admin announcing its line-up in
   * Discord. `isAttendanceClosed` is computed by the server and travels with the session, so both the
   * sessions and the records must be refetched. The schedule itself is unchanged, which is why this
   * is not `schedule`.
   */
  "attendance-window": () => [
    attendanceKeys.sessions(),
    attendanceKeys.records(),
    // The schedule screen draws the same flags on its rows — its "Mở lại điểm danh" action is only
    // there while the day is closed, so a stale session list keeps offering an action that 400s.
    settingsKeys.all,
  ],
  /**
   * Saving a formation or the team settings touches the team builder's data, and the tactics map
   * rings its "Đội N" tokens in the colours the settings hold.
   */
  formation: () => [teamBuilderKeys.all, tacticKeys.teamColors()],
  /**
   * A tactic hangs off nothing — not a week, not a battle day — so writing one leaves every other
   * screen's data untouched.
   */
  tactic: () => [tacticKeys.all],
  /** A cat race only reads the roster; writing one touches nothing else. */
  "cat-race": () => [catRaceKeys.all],
  /** An answer changes the figures, the chart and the member list, all read from the one view. */
  "class-survey": () => [classSurveyKeys.all],
  /** A submission changes the day's list and its POV counts; nothing else reads POVs. */
  pov: () => [povKeys.all],
  /**
   * A Guild's role, channels or the class roles: only the "Bang hội" tab reads them. The server's
   * own lists are Discord's and are not refetched.
   */
  "guild-discord": () => [guildKeys.discord(), guildKeys.classRoles()],
};

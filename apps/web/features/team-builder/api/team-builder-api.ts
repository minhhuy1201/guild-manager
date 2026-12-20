"use server";

import type {
  AnnouncementResult,
  CreateGuestInput,
  FormationWeek,
  Guest,
  GuildAnnouncementLinks,
  MatchFormation,
  NotifyMembersInput,
  SaveTeamSettingsInput,
  SessionFormation,
  TeamSettingsState,
  TeamNoticeReport,
  UpdateGuestInput,
} from "@guild/shared/schemas";

import { authHeader } from "@/features/auth/server";
import { type ActionResult, toActionResult } from "@/lib/action-result";
import { apiFetch } from "@/lib/api-client";

/**
 * Arguments of `saveFormation`. Not the request body: `sessionId` travels on the URL and only
 * `matches` and `version` are sent — that body is `SaveFormationInput` in `@guild/shared/schemas`.
 */
export interface SaveFormationArgs {
  /** Id of the battle day to save */
  sessionId: string;
  /** Per match: the formation with empty slots dropped, and the notes with blank ones dropped */
  matches: MatchFormation[];
  /** The saved version this draft was started from */
  version: number;
}

/**
 * Get the weeks that still hold formation data.
 * Runs on the server because the endpoint is admin-only and the token lives in an httpOnly cookie the
 * client cannot attach itself.
 * @returns The weeks, newest first; a failure value (`ok: false`) when signed out or the backend rejects it
 */
export async function fetchFormationWeeks(): Promise<ActionResult<FormationWeek[]>> {
  return toActionResult(async () =>
    apiFetch<FormationWeek[]>("/team-builder/weeks", {
      headers: await authHeader(),
    })
  );
}

/**
 * Get the formations of a week's sessions.
 * @param weekStart - Monday marker of the week (ISO string); omitted = the open week
 * @returns Sessions ordered by battle time; a failure value (`ok: false`) when signed out or the backend rejects it
 */
export async function fetchFormations(
  weekStart?: string
): Promise<ActionResult<SessionFormation[]>> {
  const query = weekStart ? `?weekStart=${encodeURIComponent(weekStart)}` : "";

  return toActionResult(async () =>
    apiFetch<SessionFormation[]>(`/team-builder/formations${query}`, {
      headers: await authHeader(),
    })
  );
}

/**
 * Overwrite the whole day's formation (1 or 2 matches), notes included.
 * @param input - sessionId and each match's formation to save
 * @returns The battle day with the formation just written; a failure value (`ok: false`) when signed out, the day is locked (409), the version is stale (412), or the backend rejects it
 */
export async function saveFormation(
  input: SaveFormationArgs
): Promise<ActionResult<SessionFormation>> {
  return toActionResult(async () =>
    apiFetch<SessionFormation>(
      `/team-builder/formations/${encodeURIComponent(input.sessionId)}`,
      {
        method: "PUT",
        body: JSON.stringify({ matches: input.matches, version: input.version }),
        headers: await authHeader(),
      }
    )
  );
}

/**
 * Get the team names, colours and icons shown on the grid's column headers.
 * Global data — one bundle for the whole app, not one per week or per battle day.
 * @returns Team number (as a decimal string) → name / colour / icon, teams on their number, default colour or colour dot are absent, plus the version; a failure value (`ok: false`) when signed out or the backend rejects it
 */
export async function fetchTeamSettings(): Promise<ActionResult<TeamSettingsState>> {
  return toActionResult(async () =>
    apiFetch<TeamSettingsState>("/team-builder/team-settings", {
      headers: await authHeader(),
    })
  );
}

/**
 * Overwrite the whole team settings bundle.
 * @param input - Team number (as a decimal string) → name / colour / icon, a team left out loses it, plus the version the draft started from
 * @returns The bundle just written, at its new version; a failure value (`ok: false`) when signed out, the version is stale (412), or the backend rejects it
 */
export async function saveTeamSettings(
  input: SaveTeamSettingsInput
): Promise<ActionResult<TeamSettingsState>> {
  return toActionResult(async () =>
    apiFetch<TeamSettingsState>("/team-builder/team-settings", {
      method: "PUT",
      body: JSON.stringify(input),
      headers: await authHeader(),
    })
  );
}

/**
 * One captured line-up image, as it crosses the Server Action boundary.
 *
 * Wrapped in an object rather than sent as a bare string: React's reply decoder counts the length of
 * every string held directly in an array against a 1,000,000 limit once the array has more than one
 * item, and two webp line-ups of ~600k characters each tripped it ("Maximum array nesting
 * exceeded") — a two-match day never reached the API. A string inside an object is not counted.
 * Next exposes no setting for that limit, so the shape is the fix.
 */
export interface AnnouncementImageArg {
  /** `data:image/webp;base64,…` */
  src: string;
}

/** Arguments of `announceFormation`. `sessionId` travels on the URL; `images` and `note` are sent. */
export interface AnnounceFormationArgs {
  /** Id of the battle day being announced */
  sessionId: string;
  /** One image per match, in match order */
  images: AnnouncementImageArg[];
  /** The Announcement note; the server trims it and treats an empty one as none */
  note?: string;
}

/**
 * Post the day's line-up to Discord, with one image per match.
 * @param input - sessionId, the captured images and the Announcement note
 * @returns How many images reached Discord; a failure value (`ok: false`) when signed out, the day is gone (404), or Discord refuses the message
 */
export async function announceFormation(
  input: AnnounceFormationArgs
): Promise<ActionResult<AnnouncementResult>> {
  return toActionResult(async () =>
    apiFetch<AnnouncementResult>(
      `/team-builder/formations/${encodeURIComponent(input.sessionId)}/announce`,
      {
        method: "POST",
        body: JSON.stringify({
          images: input.images.map((image) => image.src),
          note: input.note,
        }),
        headers: await authHeader(),
      }
    )
  );
}

/** Arguments of `notifyTeamMembers`. `sessionId` travels on the URL; the rest is the body. */
export interface NotifyTeamMembersArgs {
  /** Id of the battle day whose line-up was announced */
  sessionId: string;
  /** Limit the send to these members and matches (a retry); left out, everyone is messaged */
  notices?: NotifyMembersInput["notices"];
  /** Card image of each (match, team) that has one; a team without one is messaged in text */
  teamImages?: NotifyMembersInput["teamImages"];
  /** The Announcement note, sent again on a retry so every member reads the same DM */
  note?: string;
}

/**
 * Message each placed member which team they are in, one direct message per match.
 * @param input - sessionId, the team card images, and for a retry which members and matches to message
 * @returns How many messages were sent and who did not get one; a failure value (`ok: false`) when signed out, the day is gone (404), or its attendance is still open (400)
 */
export async function notifyTeamMembers(
  input: NotifyTeamMembersArgs
): Promise<ActionResult<TeamNoticeReport>> {
  return toActionResult(async () =>
    apiFetch<TeamNoticeReport>(
      `/team-builder/formations/${encodeURIComponent(input.sessionId)}/notify-members`,
      {
        method: "POST",
        body: JSON.stringify({
          notices: input.notices,
          teamImages: input.teamImages,
          note: input.note,
        }),
        headers: await authHeader(),
      }
    )
  );
}

/**
 * Get the role and "Báo bận" channel the manual announcement mentions.
 * @returns The active Guild's two ids, null where not picked; a failure value (`ok: false`) when signed out or the backend rejects it
 */
export async function fetchAnnouncementLinks(): Promise<
  ActionResult<GuildAnnouncementLinks>
> {
  return toActionResult(async () =>
    apiFetch<GuildAnnouncementLinks>("/team-builder/announcement-links", {
      headers: await authHeader(),
    })
  );
}

/**
 * Get the active Guild's Guests: non-members a team builder places on a scrim formation.
 * @returns Guests ordered by name; a failure value (`ok: false`) when signed out or the backend rejects it
 */
export async function fetchGuests(): Promise<ActionResult<Guest[]>> {
  return toActionResult(async () =>
    apiFetch<Guest[]>("/team-builder/guests", {
      headers: await authHeader(),
    })
  );
}

/**
 * Add a Guest to the active Guild's list. Saved at once, apart from any formation draft.
 * @param input - Name and class
 * @returns The created Guest; a failure value (`ok: false`) when the name is taken or the list is full (409)
 */
export async function createGuest(
  input: CreateGuestInput
): Promise<ActionResult<Guest>> {
  return toActionResult(async () =>
    apiFetch<Guest>("/team-builder/guests", {
      method: "POST",
      body: JSON.stringify(input),
      headers: await authHeader(),
    })
  );
}

/**
 * Rename a Guest, change their class, or both.
 * @param id - Guest id
 * @param input - The fields to change
 * @returns The Guest after the change; a failure value (`ok: false`) when it is gone (404) or the name is taken (409)
 */
export async function updateGuest(
  id: string,
  input: UpdateGuestInput
): Promise<ActionResult<Guest>> {
  return toActionResult(async () =>
    apiFetch<Guest>(`/team-builder/guests/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
      headers: await authHeader(),
    })
  );
}

/**
 * Delete a Guest from the active Guild's list.
 * @param id - Guest id
 * @returns Nothing; a failure value (`ok: false`) when it is gone (404) or the backend rejects it
 */
export async function deleteGuest(id: string): Promise<ActionResult<void>> {
  return toActionResult(async () =>
    apiFetch<void>(`/team-builder/guests/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: await authHeader(),
    })
  );
}

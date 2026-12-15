"use server";

import type {
  PovDayDetail,
  PovDaySummary,
  PovHidden,
  PovInsight,
  PovOpenResult,
  PovRow,
  PovSubmit,
  PovSubmitOutcome,
} from "@guild/shared/schemas";

import { authHeader } from "@/features/auth/server";
import { type ActionResult, toActionResult } from "@/lib/action-result";
import { apiFetch } from "@/lib/api-client";

/**
 * Get the battle days that have started, newest first, with how many POVs the caller may see.
 * @returns The days
 */
export async function fetchPovDays(): Promise<ActionResult<PovDaySummary[]>> {
  return toActionResult(async () =>
    apiFetch<PovDaySummary[]>("/povs/days", { headers: await authHeader() })
  );
}

/**
 * Get one battle day's POVs, grouped by match. Rows never carry the link.
 * @param sessionId - Battle day id
 * @returns The day and its POVs
 */
export async function fetchPovDay(sessionId: string): Promise<ActionResult<PovDayDetail>> {
  return toActionResult(async () =>
    apiFetch<PovDayDetail>(`/povs/days/${encodeURIComponent(sessionId)}`, {
      headers: await authHeader(),
    })
  );
}

/**
 * Submit a POV for a started match. The POV is saved even when the Discord post fails; the outcome
 * says which.
 * @param input - Match and link
 * @returns The saved POV and whether it was posted
 */
export async function submitPov(input: PovSubmit): Promise<ActionResult<PovSubmitOutcome>> {
  return toActionResult(async () =>
    apiFetch<PovSubmitOutcome>("/povs", {
      method: "POST",
      body: JSON.stringify(input),
      headers: await authHeader(),
    })
  );
}

/**
 * Get who viewed a POV. Only its submitter and Admins are answered; anyone else gets the refusal.
 * @param id - POV id
 * @returns One line per viewer, latest first
 */
export async function fetchPovInsight(id: string): Promise<ActionResult<PovInsight>> {
  return toActionResult(async () =>
    apiFetch<PovInsight>(`/povs/${encodeURIComponent(id)}/insight`, {
      headers: await authHeader(),
    })
  );
}

/**
 * Open a POV: the server logs one view and returns the link, or says why there is none.
 * @param id - POV id
 * @returns The link and player URL, or the POV's state
 */
export async function openPov(id: string): Promise<ActionResult<PovOpenResult>> {
  return toActionResult(async () =>
    apiFetch<PovOpenResult>(`/povs/${encodeURIComponent(id)}/open`, {
      method: "POST",
      headers: await authHeader(),
    })
  );
}

/**
 * Get the caller's own current POVs across every battle day, newest first.
 * @returns The POVs, without links; an Admin-hidden one carries its label
 */
export async function fetchMyPovs(): Promise<ActionResult<PovRow[]>> {
  return toActionResult(async () =>
    apiFetch<PovRow[]>("/povs/mine", { headers: await authHeader() })
  );
}

/**
 * Delete the caller's own POV (soft delete).
 * @param id - POV id
 * @returns Nothing on success; a failure value when the POV is not theirs or is already gone
 */
export async function deletePov(id: string): Promise<ActionResult<void>> {
  return toActionResult(async () =>
    apiFetch<void>(`/povs/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: await authHeader(),
    })
  );
}

/**
 * Hide a POV from members, or show it again. Admin only.
 * @param id - POV id
 * @param hidden - true to hide, false to show again
 * @returns The POV as the Admin now sees it
 */
export async function setPovHidden(id: string, hidden: boolean): Promise<ActionResult<PovRow>> {
  return toActionResult(async () =>
    apiFetch<PovRow>(`/povs/${encodeURIComponent(id)}/hidden`, {
      method: "PUT",
      body: JSON.stringify({ hidden } satisfies PovHidden),
      headers: await authHeader(),
    })
  );
}

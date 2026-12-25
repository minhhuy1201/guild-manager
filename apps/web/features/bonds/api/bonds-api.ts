"use server";

import type { BondChange, BondPair, OwnBond } from "@guild/shared/schemas";

import { authHeader } from "@/features/auth/server";
import { type ActionResult, toActionResult } from "@/lib/action-result";
import { apiFetch } from "@/lib/api-client";

/**
 * Get the signed-in member's Bonds, whoever declared them.
 * @returns The members on the other side, ordered by name
 */
export async function fetchOwnBonds(): Promise<ActionResult<OwnBond[]>> {
  return toActionResult(async () =>
    apiFetch<OwnBond[]>("/bonds/me", { headers: await authHeader() })
  );
}

/**
 * Get every Bond of the active Guild, for the team builder.
 * @returns The pairs; a failure without the team builder Capability
 */
export async function fetchBondPairs(): Promise<ActionResult<BondPair[]>> {
  return toActionResult(async () =>
    apiFetch<BondPair[]>("/bonds", { headers: await authHeader() })
  );
}

/**
 * Declare a Bond between the signed-in member and another one. One already there is kept.
 * @param characterId - The other member
 * @returns The member's Bonds after the change
 */
export async function addBond(
  characterId: string
): Promise<ActionResult<OwnBond[]>> {
  return toActionResult(async () =>
    apiFetch<OwnBond[]>(`/bonds/me/${encodeURIComponent(characterId)}`, {
      method: "PUT",
      headers: await authHeader(),
    })
  );
}

/**
 * Remove the Bond between the signed-in member and another one, for both of them.
 * @param characterId - The other member
 * @returns The member's Bonds after the change
 */
export async function removeBond(
  characterId: string
): Promise<ActionResult<OwnBond[]>> {
  return toActionResult(async () =>
    apiFetch<OwnBond[]>(`/bonds/me/${encodeURIComponent(characterId)}`, {
      method: "DELETE",
      headers: await authHeader(),
    })
  );
}

/**
 * Get another member's Bonds, for whoever may edit their row.
 * @param characterId - The member
 * @returns The members on the other side, ordered by name
 */
export async function fetchMemberBonds(
  characterId: string
): Promise<ActionResult<OwnBond[]>> {
  return toActionResult(async () =>
    apiFetch<OwnBond[]>(`/bonds/members/${encodeURIComponent(characterId)}`, {
      headers: await authHeader(),
    })
  );
}

/**
 * Save another member's Bonds, all or nothing.
 * @param characterId - The member
 * @param change - Who to add and who to remove
 * @returns The member's Bonds after the change
 */
export async function saveMemberBonds(
  characterId: string,
  change: BondChange
): Promise<ActionResult<OwnBond[]>> {
  return toActionResult(async () =>
    apiFetch<OwnBond[]>(`/bonds/members/${encodeURIComponent(characterId)}`, {
      method: "PATCH",
      headers: await authHeader(),
      body: JSON.stringify(change),
    })
  );
}

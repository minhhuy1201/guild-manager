import "server-only";

import type { PendingRegistration } from "@guild/shared/schemas";

import { type ActionResult, toActionResult } from "@/lib/action-result";
import { apiFetch } from "@/lib/api-client";

/**
 * Read what the "Hoàn tất hồ sơ" page prefills. Reading does not use the token up; only the submit does.
 * @param token - The `?token=` value on the page's URL
 * @returns The Guild being joined and the prefilled name and class, or the API's refusal as a value
 * (401 when the token is unknown, used or expired)
 */
export async function fetchPendingRegistration(
  token: string
): Promise<ActionResult<PendingRegistration>> {
  return toActionResult(() =>
    apiFetch<PendingRegistration>(
      `/auth/register/${encodeURIComponent(token)}`,
      { cache: "no-store" }
    )
  );
}

"use server";

import type {
  AuthTokens,
  CompleteRegistrationInput,
} from "@guild/shared/schemas";

import { type ActionResult, toActionResult } from "@/lib/action-result";
import { apiFetch } from "@/lib/api-client";
import { createSession } from "./session";

/**
 * Finish the "Hoàn tất hồ sơ" step: the API creates the member and the session cookies are written,
 * so the player is signed in when this resolves.
 * @param input - The pending-registration token and the in-game name and class the player confirmed
 * @returns Success, or the API's refusal as a value: 401 when the token is used or older than 15
 * minutes, 409 when the Discord ID got a member while the step waited
 */
export async function completeRegistration(
  input: CompleteRegistrationInput
): Promise<ActionResult<void>> {
  return toActionResult(async () => {
    const tokens = await apiFetch<AuthTokens>("/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });

    await createSession(tokens);
  });
}

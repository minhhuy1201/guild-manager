import type { GuildId, SwitchGuildInput } from "@guild/shared/schemas";

import { ROUTES } from "@/config/routes";
import { ApiError } from "@/lib/api-client";

import { guildChannel } from "../lib/guild-channel";

/** Shown when a failed answer carries no message, e.g. a 5xx error page instead of JSON. */
const SWITCH_FAILED_MESSAGE = "Không đổi được bang, vui lòng thử lại.";

/**
 * Read the `{ message }` a failed `/chon-bang` answer carries.
 * @param response - The failed response
 * @returns Its message, or the generic one when the body has none
 */
async function failureMessage(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (
    typeof body === "object" &&
    body !== null &&
    "message" in body &&
    typeof body.message === "string"
  ) {
    return body.message;
  }

  return SWITCH_FAILED_MESSAGE;
}

/**
 * Ask the app's own `/chon-bang` Route Handler to switch the Admin's Guild. It calls the Next server,
 * not the backend, so it does not go through `apiFetch`. Every other tab is told of the switch: the
 * cookie is shared, so their requests act on the new Guild from now on.
 * @param guildId - Slug of the Guild to manage
 * @returns A promise resolving once the cookie is written
 * @throws ApiError with the message to show when the switch is refused
 */
export async function switchGuild(guildId: string): Promise<void> {
  const response = await fetch(ROUTES.switchGuild, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ guildId } satisfies SwitchGuildInput),
  });
  if (!response.ok) {
    throw new ApiError(await failureMessage(response), response.status);
  }

  guildChannel().postMessage(guildId);
}

/**
 * Ask the same Route Handler which Guild this browser's requests act on now.
 * @returns Its slug, or null when the server would not say (e.g. an expired session)
 */
export async function fetchActiveGuild(): Promise<GuildId | null> {
  const response = await fetch(ROUTES.switchGuild);
  if (!response.ok) return null;

  const body: { guildId: GuildId } = await response.json();
  return body.guildId;
}

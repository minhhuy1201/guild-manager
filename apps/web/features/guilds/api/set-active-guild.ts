import "server-only";

import { fetchMe, setActiveGuildCookie } from "@/features/auth/server";
import { type ActionResult, toActionResult } from "@/lib/action-result";
import { ApiError } from "@/lib/api-client";

/** Shown when the slug is not on the Admin's list, e.g. a stale tab or a hand-made request. */
const UNKNOWN_GUILD_MESSAGE = "Không tìm thấy bang này.";

/**
 * Remember the Guild an Admin wants to manage. The slug is checked against the Admin's own list from
 * `/auth/me` first: the API answers 400 to an unknown slug on every call, so a bad cookie would lock
 * the Admin out of the whole app.
 *
 * Called from the `/chon-bang` Route Handler, never as a Server Action: a Server Action that writes a
 * cookie streams a re-render of the open page back, and the reload that follows a switch cuts that
 * stream off, which Next shows as its "This page couldn't load" screen.
 * @param guildId - Slug of the Guild to manage
 * @returns Nothing on success; the failure as a value (not an Admin, unknown slug, expired session)
 */
export async function setActiveGuild(
  guildId: string
): Promise<ActionResult<void>> {
  return toActionResult(async () => {
    const me = await fetchMe();
    if (!me.ok) throw new ApiError(me.message, me.statusCode);
    if (!me.data.guilds.some((guild) => guild.id === guildId)) {
      throw new ApiError(UNKNOWN_GUILD_MESSAGE, 404);
    }

    await setActiveGuildCookie(guildId);
  });
}

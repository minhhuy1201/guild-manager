import { redirect } from "next/navigation";
import { GUILD_LINK_PARAM } from "@guild/shared/lib";

import { ErrorNotice } from "@/components/shared/error-notice";
import { ROUTES } from "@/config/routes";
import { AttendanceScreen } from "@/features/attendance";
import { loginErrorMessage } from "@/features/auth";
import { getActor, getMe } from "@/features/auth/server";
import { LinkedGuild, linkedGuildTarget } from "@/features/guilds";

/**
 * Route /diem-danh - composes the attendance feature's screen.
 * Reads the role on the server to decide whether this person sees the whole guild or only their own character.
 * @param props.searchParams - `error`, set when another page redirected here rather than render, and
 * the Guild of the Discord message whose link opened the page
 * @returns The attendance screen, held back while an Admin is moved to the linked Guild
 */
export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; [GUILD_LINK_PARAM]?: string }>;
}) {
  const session = await getActor();

  // proxy.ts already blocked visitors; this branch only tells TypeScript `session` is not null.
  if (!session) redirect(ROUTES.login);

  const { error, [GUILD_LINK_PARAM]: linked } = await searchParams;
  const message = loginErrorMessage(error);
  const me = linked === undefined ? null : await getMe();
  // No link, or the session could not be read: leave the address alone for a reload to try again.
  const link =
    linked !== undefined && me?.ok
      ? { guildId: linkedGuildTarget(session.role, me.data.activeGuild, me.data.guilds, linked) }
      : null;

  return (
    <>
      {message && <ErrorNotice message={message} />}
      {link && <LinkedGuild guildId={link.guildId} />}
      {!link?.guildId && <AttendanceScreen actor={session} />}
    </>
  );
}

import { redirect } from "next/navigation";
import { GuildRole } from "@guild/shared/enums";
import { GUILD_LINK_PARAM } from "@guild/shared/lib";

import { ErrorNotice } from "@/components/shared/error-notice";
import { ROUTES } from "@/config/routes";
import { AttendanceScreen } from "@/features/attendance";
import { loginErrorMessage } from "@/features/auth";
import { getActor, getMe, type SessionActor } from "@/features/auth/server";
import { LinkedGuild } from "@/features/guilds";

/**
 * What a link naming a Guild does for this viewer. Only an Admin is moved, and only to a Guild on
 * their own list: an unknown slug in the cookie would have the API refuse every call.
 * @param actor - The signed-in user
 * @param linked - Slug the link names
 * @returns The Guild to move to, or a null `guildId` when the link moves nobody; null when the
 * session could not be read, which leaves the address alone for a reload to try again
 */
async function followLink(actor: SessionActor, linked: string) {
  const me = await getMe();
  if (!me.ok) return null;

  const isElsewhere =
    actor.role === GuildRole.ADMIN &&
    linked !== me.data.activeGuild?.id &&
    me.data.guilds.some((guild) => guild.id === linked);

  return { guildId: isElsewhere ? linked : null };
}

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
  const link = linked === undefined ? null : await followLink(session, linked);

  return (
    <>
      {message && <ErrorNotice message={message} />}
      {link && <LinkedGuild guildId={link.guildId} />}
      {!link?.guildId && <AttendanceScreen actor={session} />}
    </>
  );
}

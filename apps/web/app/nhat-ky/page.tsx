import { GuildRole } from "@guild/shared/enums";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ROUTES } from "@/config/routes";
import { AuditScreen } from "@/features/audit";
import { WEB_AUTH_ERROR } from "@/features/auth";
import { getActor } from "@/features/auth/server";

export const metadata: Metadata = {
  title: "Nhật ký - Liên đoàn Mèo Mập",
  description: "Nhật ký thao tác của ADMIN, Đương Gia và Quản lý",
};

/**
 * Route "/nhat-ky" - the audit log; an Admin or a Guild Leader only. No Grant opens it, so this is a
 * role check, not a Capability one. The role comes from /auth/me via `getActor`, never from the
 * token, which can be a day old.
 * @returns The audit log page
 */
export default async function AuditLogPage() {
  const session = await getActor();
  const canOpen =
    session && (session.role === GuildRole.ADMIN || session.role === GuildRole.GUILD_LEADER);
  if (!canOpen) {
    redirect(`${ROUTES.attendance}?error=${WEB_AUTH_ERROR.notGranted}`);
  }

  return <AuditScreen />;
}

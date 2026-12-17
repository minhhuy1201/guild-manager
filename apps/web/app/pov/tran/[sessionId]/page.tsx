import { Capability } from "@guild/shared/enums";
import { can } from "@guild/shared/lib";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ROUTES } from "@/config/routes";
import { getActor } from "@/features/auth/server";
import { PovDayScreen } from "@/features/pov";

export const metadata: Metadata = {
  title: "POV - Mèo Mập Giang Hồ",
  description: "POV của một ngày đánh",
};

interface PovDayPageProps {
  /** Route parameters: the battle day's id */
  params: Promise<{ sessionId: string }>;
}

/**
 * Route "/pov/tran/[sessionId]" - one battle day's POVs and the submit form; needs the POV
 * Capability, otherwise it sends the caller back to the POV list.
 * @param params - Route parameters carrying the battle day id
 * @returns The day page
 */
export default async function PovDayPage({ params }: PovDayPageProps) {
  const { sessionId } = await params;
  const session = await getActor();

  if (!session || !can(session, Capability.POV)) redirect(ROUTES.pov);

  return <PovDayScreen sessionId={sessionId} />;
}

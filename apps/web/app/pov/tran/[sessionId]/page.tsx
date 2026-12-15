import type { Metadata } from "next";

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
 * Route "/pov/tran/[sessionId]" - one battle day's POVs and the submit form.
 * @param params - Route parameters carrying the battle day id
 * @returns The day page
 */
export default async function PovDayPage({ params }: PovDayPageProps) {
  const { sessionId } = await params;

  return <PovDayScreen sessionId={sessionId} />;
}

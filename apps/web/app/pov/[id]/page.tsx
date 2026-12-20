import type { Metadata } from "next";

import { PovScreen } from "@/features/pov";

export const metadata: Metadata = {
  title: "POV - Liên đoàn Mèo Mập",
  description: "Xem một POV",
};

interface PovPageProps {
  /** Route parameters: the POV's id */
  params: Promise<{ id: string }>;
}

/**
 * Route "/pov/[id]" - one POV, the target of the Discord "Xem POV" button.
 * @param params - Route parameters carrying the POV id
 * @returns The POV page
 */
export default async function PovViewPage({ params }: PovPageProps) {
  const { id } = await params;

  return <PovScreen id={id} />;
}

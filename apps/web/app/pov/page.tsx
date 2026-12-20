import type { Metadata } from "next";

import { PovListScreen } from "@/features/pov";

export const metadata: Metadata = {
  title: "POV - Liên đoàn Mèo Mập",
  description: "POV của từng trận đánh",
};

/**
 * Route "/pov" - the started battle days with their POV counts.
 * @returns The POV list page
 */
export default function PovPage() {
  return <PovListScreen />;
}

import Link from "next/link";
import { ClipboardCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ROUTES } from "@/config/routes";
import { DiscordLoginButton } from "@/features/auth";

/** Signed in there is nothing to log into, so the one button says where it goes. */
const SIGNED_IN_LABEL = "Vào điểm danh";

interface AttendanceCtaProps {
  /** Whether the visitor already has a session */
  isSignedIn: boolean;
}

/**
 * The landing page's one login button: sign in and land on attendance.
 *
 * Signed in, it is a plain link to the attendance page. Signed out, it starts the Discord OAuth flow
 * with `redirect` already pointing at the attendance page, rather than dropping the visitor on the
 * login screen to press a second button.
 * @param isSignedIn - Whether the visitor already has a session
 * @returns The button, in whichever of its two forms the session calls for
 */
export function AttendanceCta({ isSignedIn }: AttendanceCtaProps) {
  if (!isSignedIn) {
    return <DiscordLoginButton redirect={ROUTES.attendance} />;
  }

  return (
    <Button
      size="lg"
      nativeButton={false}
      render={<Link href={ROUTES.attendance} />}
    >
      <ClipboardCheck />
      {SIGNED_IN_LABEL}
    </Button>
  );
}

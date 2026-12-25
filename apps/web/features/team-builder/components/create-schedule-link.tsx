"use client";

import Link from "next/link";
import { Capability } from "@guild/shared/enums";
import { can } from "@guild/shared/lib";

import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/config/routes";
import { useSession } from "@/features/auth";

/**
 * The way out of a week with no battles, for whoever may add them. A component of its own so only
 * the empty branch of the team builder reads the session.
 * @returns A link to the schedule tab, or nothing without the schedule Capability
 */
export function CreateScheduleLink() {
  const { data: session } = useSession();

  if (!session || !can(session, Capability.SCHEDULE)) return null;

  return (
    <Link href={ROUTES.settings} className={buttonVariants()}>
      Tạo lịch đánh
    </Link>
  );
}

"use client";

import { useState } from "react";
import { Plane } from "lucide-react";

import { Button } from "@/components/ui/button";
import { isVisitingGuild, useSession } from "@/features/auth";
import { BondButton } from "@/features/bonds";
import { useCharacters } from "../hooks/use-attendance";
import { AutoAttendToggle } from "./auto-attend-toggle";
import { LeaveDialog } from "./leave-dialog";
import { MyLeaveBanner } from "./my-leave-banner";

interface LeaveSectionProps {
  /** Whether the viewer may file leaves for others */
  canManageOthers: boolean;
}

/**
 * The attendance screen's standing-answer entries: the button that opens the leave dialog beside the
 * Auto-attend switch and the Bond button, and the viewer's own leaves under them.
 * @param canManageOthers - Whether the viewer may file leaves for others
 * @returns The section, or nothing in a Guild the viewer's character is not in
 */
export function LeaveSection({ canManageOthers }: LeaveSectionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { data: session, isPending: isSessionPending } = useSession();
  const { data: characters } = useCharacters();

  const ownCharacterId = session?.character?.id ?? null;

  // These controls act for the viewer's own character, which another Guild refuses.
  if (isSessionPending || (session && isVisitingGuild(session))) return null;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" onClick={() => setIsOpen(true)}>
          <Plane />
          Xin nghỉ phép
        </Button>
        <AutoAttendToggle />
        {ownCharacterId && (
          <BondButton
            characters={characters ?? []}
            ownCharacterId={ownCharacterId}
          />
        )}
      </div>
      <MyLeaveBanner />
      <LeaveDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        canManageOthers={canManageOthers}
        ownCharacterId={ownCharacterId}
        characters={characters ?? []}
      />
    </section>
  );
}

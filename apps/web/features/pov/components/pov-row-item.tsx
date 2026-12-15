import Link from "next/link";
import type { PovRow } from "@guild/shared/schemas";
import type { ReactNode } from "react";

import { RowActions } from "@/components/shared/action-buttons";
import { GuildClassIcon } from "@/components/shared/guild-class-icon";
import { Badge } from "@/components/ui/badge";
import { povPath } from "@/config/routes";
import { cn } from "@/lib/utils";
import { PovLabelBadge } from "./pov-label-badge";
import { PovTeamChip } from "./pov-team-chip";

interface PovRowItemProps {
  /** The POV to show */
  pov: PovRow;
  /** Whole row opens the POV. False for a POV the caller may not open (hidden), a plain row */
  isLinked?: boolean;
  /** Secondary line under the name, e.g. the match label in "POV của tôi" */
  caption?: string;
  /** Action at the row's end, e.g. delete. Sits above the row's link */
  trailing?: ReactNode;
}

/**
 * One POV as a row: class icon, bold submitter name, team chip, a "của tôi" mark and a state badge.
 * When linked, the whole row is the one link to the POV; a plain row keeps the same look without it.
 * @param pov - The POV
 * @param isLinked - Whether the whole row opens the POV
 * @param caption - Secondary line under the name
 * @param trailing - Action at the row's end
 * @returns The list item
 */
export function PovRowItem({ pov, isLinked = true, caption, trailing }: PovRowItemProps) {
  return (
    <li
      className={cn(
        "relative flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-inner border border-border bg-card px-3 py-2",
        isLinked &&
          "transition-colors duration-[var(--duration-fast)] hover:bg-foreground/5 focus-within:ring-3 focus-within:ring-ring/50"
      )}
    >
      <GuildClassIcon guildClass={pov.guildClass} />
      {isLinked ? (
        <Link href={povPath(pov.id)} className="font-semibold">
          <span className="absolute inset-0 rounded-inner" />
          {pov.submitterName}
        </Link>
      ) : (
        <span className="font-semibold">{pov.submitterName}</span>
      )}
      <PovTeamChip teamNumber={pov.teamNumber} teamName={pov.teamName} />
      {pov.isMine && <Badge variant="secondary">Của tôi</Badge>}
      {pov.label !== "VISIBLE" && <PovLabelBadge label={pov.label} />}
      {trailing && <RowActions className="relative ml-auto">{trailing}</RowActions>}
      {caption && <span className="basis-full text-sm text-muted-foreground">{caption}</span>}
    </li>
  );
}

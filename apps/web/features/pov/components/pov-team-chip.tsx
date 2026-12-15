"use client";

import { Badge } from "@/components/ui/badge";
import { useTeamColors } from "@/features/tactics";
import { TEAM_COLOR_STYLES, resolveTeamColor } from "@/lib/team-color";
import { cn } from "@/lib/utils";
import { OUT_OF_ROSTER_LABEL } from "../lib/pov-text";

interface PovTeamChipProps {
  /** Team the submitter was placed in at submission; null = outside the line-up */
  teamNumber: number | null;
  /** That team's name at submission; null together with `teamNumber` */
  teamName: string | null;
}

/**
 * The submitter's team on a POV, with the dot in the colour the team builder shows it in.
 * Until the chosen colours load, the dot takes the team's default colour.
 * @param props - The team captured on the POV
 * @returns The chip
 */
export function PovTeamChip({ teamNumber, teamName }: PovTeamChipProps) {
  const teamColors = useTeamColors();

  if (teamNumber === null || teamName === null) {
    return <Badge variant="secondary">{OUT_OF_ROSTER_LABEL}</Badge>;
  }

  const color = resolveTeamColor(teamNumber, teamColors);

  return (
    <Badge variant="outline">
      <span
        data-slot="team-dot"
        aria-hidden
        className={cn("size-2 rounded-full", TEAM_COLOR_STYLES[color].marker)}
      />
      {teamName}
    </Badge>
  );
}

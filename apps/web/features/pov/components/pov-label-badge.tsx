import { EyeOff, Replace, Trash2 } from "lucide-react";
import type { PovLabel } from "@guild/shared/schemas";
import type { ReactNode } from "react";

import { StatusBadge, type BadgeTone } from "@/components/shared/status-badge";
import { POV_LABEL_TEXT } from "../lib/pov-text";

interface LabelBadge {
  tone: BadgeTone;
  icon: ReactNode;
}

/** Same tones as the day list's rows: an Admin hiding is a danger, a replaced or deleted POV is only history. */
const LABEL_BADGE: Record<Exclude<PovLabel, "VISIBLE">, LabelBadge> = {
  HIDDEN: { tone: "danger", icon: <EyeOff /> },
  REPLACED: { tone: "muted", icon: <Replace /> },
  DELETED: { tone: "muted", icon: <Trash2 /> },
};

interface PovLabelBadgeProps {
  /** The POV's state */
  label: Exclude<PovLabel, "VISIBLE">;
}

/**
 * The state badge of a POV that members cannot open.
 * @param label - The POV's non-visible state
 * @returns The badge
 */
export function PovLabelBadge({ label }: PovLabelBadgeProps) {
  const { tone, icon } = LABEL_BADGE[label];

  return (
    <StatusBadge tone={tone}>
      {icon}
      {POV_LABEL_TEXT[label]}
    </StatusBadge>
  );
}

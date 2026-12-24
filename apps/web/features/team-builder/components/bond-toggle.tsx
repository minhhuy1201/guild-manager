import { EyeOff } from "lucide-react";

import { Button } from "@/components/ui/button";

interface BondToggleProps {
  /** What pressing it hides */
  label: string;
  /** Whether that part is switched off */
  isHidden: boolean;
  onToggle: () => void;
}

/**
 * A switch that takes Bond marks off the line-up, beside the match tabs.
 * @param label - What pressing it hides
 * @param isHidden - Whether that part is off
 * @param onToggle - Flip it
 * @returns A pressable button
 */
export function BondToggle({ label, isHidden, onToggle }: BondToggleProps) {
  return (
    <Button
      type="button"
      size="sm"
      variant={isHidden ? "default" : "outline"}
      aria-pressed={isHidden}
      onClick={onToggle}
    >
      <EyeOff />
      {label}
    </Button>
  );
}

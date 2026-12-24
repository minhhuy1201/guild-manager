import { EyeOff } from "lucide-react";

import { Button } from "@/components/ui/button";

interface BondToggleProps {
  /** Whether the Bond marks are switched off */
  isHidden: boolean;
  onToggle: () => void;
}

/**
 * The switch that takes every Bond mark off the line-up, beside the match tabs.
 * @param isHidden - Whether the marks are off
 * @param onToggle - Flip them
 * @returns A pressable button
 */
export function BondToggle({ isHidden, onToggle }: BondToggleProps) {
  return (
    <Button
      type="button"
      size="sm"
      variant={isHidden ? "default" : "outline"}
      aria-pressed={isHidden}
      onClick={onToggle}
    >
      <EyeOff />
      Ẩn Nhất Tuyến Khiên
    </Button>
  );
}

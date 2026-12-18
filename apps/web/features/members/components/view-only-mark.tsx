import { Lock } from "lucide-react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface ViewOnlyMarkProps {
  /** Why the row cannot be changed, shown in the popover and read by screen readers */
  reason: string;
}

/**
 * Takes the place of a row's action buttons when the viewer may look but not touch.
 * A popover, not a tooltip: a tap opens it, so the reason is readable on a phone.
 * @param props.reason - Why the row is read-only
 * @returns A lock button that opens the reason
 */
export function ViewOnlyMark({ reason }: ViewOnlyMarkProps) {
  return (
    <Popover>
      <PopoverTrigger
        className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-sm:size-10"
      >
        <Lock className="size-4" aria-hidden />
        <span className="sr-only">{reason}</span>
      </PopoverTrigger>
      <PopoverContent className="w-auto max-w-64">{reason}</PopoverContent>
    </Popover>
  );
}

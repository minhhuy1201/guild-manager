import { Link2 } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * The mark of a bonded member, on the corner of the class avatar: filled once a partner stands in
 * the same team, quiet while they are all elsewhere.
 * @param isActive - Whether a Bond counts in the open match
 * @returns The disc
 */
export function BondDisc({ isActive }: { isActive: boolean }) {
  return (
    <span
      role="img"
      aria-label={
        isActive ? "Nhất Tuyến Khiên đang có tác dụng" : "Có Nhất Tuyến Khiên"
      }
      className={cn(
        "absolute -right-1.5 -bottom-1.5 flex size-4 items-center justify-center rounded-full transition-colors duration-[var(--duration-fast)]",
        isActive
          ? "bg-jade text-jade-foreground ring-2 ring-card"
          : "bg-card text-muted-foreground ring-1 ring-border"
      )}
    >
      <Link2 className="size-2.5" strokeWidth={2.75} aria-hidden />
    </span>
  );
}

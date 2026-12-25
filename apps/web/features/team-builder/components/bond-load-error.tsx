import { Button } from "@/components/ui/button";

interface BondLoadErrorProps {
  /** Why the Bonds did not load */
  message: string;
  onRetry: () => void;
}

/**
 * One line saying the Bond marks are missing. The line-up itself is unaffected, so it takes no more
 * room than that.
 * @param message - Why the load failed
 * @param onRetry - Load again
 * @returns The alert line
 */
export function BondLoadError({ message, onRetry }: BondLoadErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-2 text-sm text-destructive"
    >
      <span>{message}</span>
      <Button type="button" variant="outline" size="xs" onClick={onRetry}>
        Thử lại
      </Button>
    </div>
  );
}

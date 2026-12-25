"use client";

import Link from "next/link";
import { AlertCircle, ArrowLeft, RefreshCw } from "lucide-react";

import { GuildSeal } from "@/components/shared/guild-seal";
import { OrnamentDivider } from "@/components/shared/ornament-divider";
import { Button, buttonVariants } from "@/components/ui/button";
import { PAGE_NAV_TRANSITION } from "@/lib/page-transition";

/** Where to go when loading again cannot help. */
export interface ErrorBackLink {
  href: string;
  label: string;
}

type ErrorStateProps = {
  /** Message to show — pass the backend's Vietnamese `ApiError.message` straight through. */
  message: string;
} & (
  | {
      /** Called when the user asks to load the data again. */
      onRetry: () => void;
      back?: never;
    }
  | {
      /** Offered in place of the retry. */
      back: ErrorBackLink;
      onRetry?: never;
    }
);

/**
 * Error block with one way forward, shown in place of a card's or table's content
 * when its queries fail: a retry, or a link back when a retry cannot help.
 * Presentational only — the caller owns the retry logic.
 * @param message - Error message to display
 * @param onRetry - Handler invoked when the retry button is pressed
 * @param back - Link shown instead of the retry button
 * @returns Centered error block with a retry button or a back link
 */
export function ErrorState({ message, onRetry, back }: ErrorStateProps) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center">
      <GuildSeal tone="destructive" glyph={<AlertCircle />} />
      <OrnamentDivider stroke="brush" align="center" className="w-24" />
      <p className="text-sm text-destructive">{message}</p>
      {back ? (
        <Link
          href={back.href}
          transitionTypes={PAGE_NAV_TRANSITION}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ArrowLeft />
          {back.label}
        </Link>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw />
          Thử lại
        </Button>
      )}
    </div>
  );
}

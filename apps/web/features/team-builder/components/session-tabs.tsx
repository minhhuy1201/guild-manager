"use client";

import { Lock } from "lucide-react";
import type { MatchFormation, SessionFormation } from "@guild/shared/schemas";

import { SessionLabel } from "@/components/shared/session-label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { getSessionSubtitle, joinSessionMeta } from "@/features/attendance";

interface SessionTabsProps {
  /** Battles of the week, ordered by battle time */
  sessions: SessionFormation[];
  /** Battle whose tab is open */
  activeSessionId: string | null;
  /** Battles holding unsaved changes */
  dirtySessionIds: Set<string>;
  /** Called with the battle the user switched to */
  onSelect: (sessionId: string) => void;
  /** Total slots of one match, for the "12/60" badge */
  slotCount: number;
}

/**
 * Progress label for a day: one count per match, e.g. "12/60 · 8/60".
 * @param matches - Saved line-up of each match of the day
 * @param slotCount - Total slots of one match
 * @returns The label, or null when the day has nothing saved
 */
function matchProgress(
  matches: MatchFormation[],
  slotCount: number
): string | null {
  if (matches.length === 0) return null;

  // Counts people placed, not notes — a note on an empty slot fills nothing.
  return matches
    .map((match) => `${Object.keys(match.slots).length}/${slotCount}`)
    .join(" · ");
}

/**
 * One tab per battle of the week, so all three are visible without opening
 * anything. Marks the Guild War, and flags a locked battle and unsaved edits.
 * @param sessions - Battles of the week
 * @param activeSessionId - Battle whose tab is open
 * @param dirtySessionIds - Battles holding unsaved changes
 * @param onSelect - Called with the battle the user switched to
 * @param slotCount - Total slots of one match
 * @returns The battle tab bar
 */
export function SessionTabs({
  sessions,
  activeSessionId,
  dirtySessionIds,
  onSelect,
  slotCount,
}: SessionTabsProps) {
  return (
    <Tabs
      value={activeSessionId ?? undefined}
      onValueChange={(value) => onSelect(String(value))}
    >
      {/*
        TabsList's default height hangs off the `group-data-horizontal/tabs` modifier, so a bare
        `h-auto` does NOT override it: tailwind-merge treats two classes under different modifiers as
        non-conflicting, and with equal specificity the one emitted later wins. It has to be
        overridden under that same modifier - otherwise the row of session cards is squeezed to 32px
        and spills over the "Trận 1 / Tạo trận 2" row below it.
      */}
      <TabsList className="grid w-full grid-cols-1 gap-2 border-0 bg-transparent p-0 shadow-none dark:bg-transparent group-data-horizontal/tabs:h-auto sm:grid-cols-2 lg:grid-cols-3">
        {sessions.map((session) => {
          const subtitle = getSessionSubtitle(session);
          const progress = matchProgress(session.matches, slotCount);
          return (
            <TabsTrigger
              key={session.sessionId}
              value={session.sessionId}
              className={cn(
                "h-auto flex-col items-center justify-center gap-0.5 rounded-inner border border-border bg-card px-3 py-3 text-sm font-medium not-data-active:hover:border-jade/60 not-data-active:hover:bg-foreground/5",
                "data-active:border-primary data-active:bg-primary data-active:text-primary-foreground data-active:*:text-primary-foreground",
                // In dark, `primary` is a bright periwinkle; a card-sized block of it is out of tone, so the
                // selected battle is a primary wash with a primary edge and normal text.
                "dark:data-active:border-primary dark:data-active:bg-primary/20 dark:data-active:text-foreground dark:data-active:*:text-foreground dark:data-active:shadow-[inset_0_1px_0_var(--card-highlight)]"
              )}
            >
              <SessionLabel session={session} size="sm">
                {session.locked ? <Lock className="size-3 opacity-70" /> : null}
                {dirtySessionIds.has(session.sessionId) ? (
                  <span
                    role="img"
                    className="size-2 rounded-full bg-current"
                    aria-label="Còn thay đổi chưa lưu"
                  />
                ) : null}
              </SessionLabel>
              <span className="text-xs font-normal opacity-80">
                {joinSessionMeta(subtitle, progress)}
              </span>
            </TabsTrigger>
          );
        })}
      </TabsList>
    </Tabs>
  );
}

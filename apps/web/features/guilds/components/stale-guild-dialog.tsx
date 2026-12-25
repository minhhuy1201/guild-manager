"use client";

import { useEffect, useRef } from "react";
import { RefreshCw, Undo2 } from "lucide-react";
import type { GuildSummary } from "@guild/shared/schemas";

import { MutationForm } from "@/components/shared/mutation-form";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { allowLeave, hasUnsavedWork } from "@/hooks/use-unsaved-work";
import { switchGuild } from "../api/switch-guild";
import { useStaleGuild } from "../hooks/use-stale-guild";
import { loadNewGuild } from "../lib/load-new-guild";
import { SWITCH_FAILED_MESSAGE } from "../lib/switch-failed-message";

interface StaleGuildDialogProps {
  /** The Guild the page was loaded on */
  shownGuild: GuildSummary;
  /** Every Guild the Admin may pick */
  guilds: GuildSummary[];
}

/** Leave this tab's Guild behind. The dialog already said the changes are lost. */
function reloadOnNewGuild(): void {
  if (hasUnsavedWork()) allowLeave();
  loadNewGuild();
}

/**
 * The dialog over a tab whose Guild is no longer the one requests act on. It cannot be dismissed:
 * the Admin either loads the new Guild, or writes the cookie back to this tab's Guild and keeps the
 * page, drafts included.
 * @param props - See `StaleGuildDialogProps`
 * @returns The dialog, closed while the tab is up to date
 */
export function StaleGuildDialog({ shownGuild, guilds }: StaleGuildDialogProps) {
  const { otherGuildId, tabGuildId, dismiss } = useStaleGuild(shownGuild.id);
  const popupRef = useRef<HTMLDivElement>(null);
  const isOpen = otherGuildId !== null;
  const tabName = guilds.find((guild) => guild.id === tabGuildId)?.name;
  const otherName = guilds.find((guild) => guild.id === otherGuildId)?.name;

  // The focus trap is not enough: a screen's shortcuts listen on `window`, and an older dialog
  // closes on Escape wherever it was pressed, dropping its draft. Capture runs before both.
  useEffect(() => {
    if (!isOpen) return;

    /**
     * Keep a key press that belongs to the page from reaching it.
     * @param event - The keydown
     */
    function block(event: KeyboardEvent) {
      const isInside =
        event.target instanceof Node && popupRef.current?.contains(event.target);
      if (isInside && event.key !== "Escape") return;

      event.stopPropagation();
      // Or the browser offers to save the page, as it would for an unbound Ctrl+S.
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
      }
    }

    window.addEventListener("keydown", block, true);
    return () => window.removeEventListener("keydown", block, true);
  }, [isOpen]);

  return (
    <Dialog open={isOpen} disablePointerDismissal>
      {/* Focus lands on the panel, not on a button: Enter pressed out of habit must not reload. */}
      <DialogContent ref={popupRef} initialFocus={popupRef} showCloseButton={false}>
        {isOpen && (
          <MutationForm
            title="Bang đang chọn đã đổi"
            description={
              <p className="text-sm text-muted-foreground">
                Bạn đã chuyển sang {otherName} ở một tab khác, còn tab này đang hiện {tabName}.
                {hasUnsavedWork() && " Tải lại thì các thay đổi chưa lưu ở đây mất."}
              </p>
            }
            submitLabel={`Quay về ${tabName}`}
            pendingLabel="Đang chuyển..."
            submitIcon={<Undo2 />}
            cancelLabel="Tải lại"
            cancelIcon={<RefreshCw />}
            onCancel={reloadOnNewGuild}
            fallbackError={SWITCH_FAILED_MESSAGE}
            successMessage={null}
            run={() => switchGuild(tabGuildId)}
            onDone={dismiss}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

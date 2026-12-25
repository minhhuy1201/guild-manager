"use client";

import { ArrowRightLeft } from "lucide-react";
import type { GuildSummary } from "@guild/shared/schemas";

import { MutationDialog } from "@/components/shared/mutation-dialog";
import { SWITCH_FAILED_MESSAGE } from "../lib/switch-failed-message";

interface SwitchGuildDialogProps {
  /** The Guild waiting on the answer, null while nothing is asked */
  guild: GuildSummary | null;
  /** Called to stay on the current Guild */
  onClose: () => void;
  /** Switch and drop the page's changes; rejects when the switch is refused */
  onConfirm: (guildId: string) => Promise<void>;
}

/**
 * The question asked before a Guild switch drops unsaved changes. Nothing is sent until the answer
 * is yes, so staying leaves the screen and every request on the same Guild.
 * @param props - See `SwitchGuildDialogProps`
 * @returns The confirmation dialog
 */
export function SwitchGuildDialog({ guild, onClose, onConfirm }: SwitchGuildDialogProps) {
  return (
    <MutationDialog
      open={guild !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Chuyển bang khi chưa lưu?"
      description={
        <p className="text-sm text-muted-foreground">
          Trang này có thay đổi chưa lưu. Chuyển sang {guild?.name} thì các thay đổi đó mất.
        </p>
      }
      submitLabel="Chuyển bang"
      pendingLabel="Đang chuyển..."
      submitIcon={<ArrowRightLeft />}
      variant="destructive"
      cancelLabel="Ở lại"
      showCancel
      fallbackError={SWITCH_FAILED_MESSAGE}
      successMessage={null}
      run={async () => {
        if (guild) await onConfirm(guild.id);
      }}
    />
  );
}

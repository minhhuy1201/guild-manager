"use client";

import type { Guest } from "@guild/shared/schemas";

import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { useDeleteGuest } from "../hooks/use-guest-mutations";

interface DeleteGuestDialogProps {
  /** Guest about to be deleted; null closes the dialog */
  guest: Guest | null;
  /** Called when the dialog closes */
  onClose: () => void;
}

/**
 * Confirm deleting a Guest. Like deleting a member, the formation cells they held are only emptied,
 * every day included, and the notes on those cells stay.
 * @param guest - Guest about to be deleted; null closes the dialog
 * @param onClose - Called when the dialog closes
 * @returns The delete confirmation dialog
 */
export function DeleteGuestDialog({ guest, onClose }: DeleteGuestDialogProps) {
  const deleteMutation = useDeleteGuest();

  return (
    <ConfirmDeleteDialog
      open={guest !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      // The shell does not mount the body while closed, so the empty branch never renders; it exists
      // because `title` is a required string while `guest` is nullable.
      title={guest ? `Xoá khách ${guest.name}?` : ""}
      submitLabel="Xoá khách"
      pendingLabel="Đang xoá..."
      fallbackError="Không xoá được khách này."
      successMessage={guest ? `Đã xoá ${guest.name}.` : null}
      run={async () => {
        if (!guest) return;
        await deleteMutation.mutateAsync(guest.id);
      }}
    >
      <div className="text-sm">
        Khách sẽ mất khỏi danh sách của bang. Các ô đội hình khách đã đứng, kể
        cả ngày đã đánh, chỉ bị bỏ trống, ghi chú trên ô vẫn còn.
      </div>
    </ConfirmDeleteDialog>
  );
}

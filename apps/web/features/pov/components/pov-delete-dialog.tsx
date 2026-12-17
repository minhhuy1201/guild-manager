"use client";

import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { useDeletePov } from "../hooks/use-pov";

interface PovDeleteDialogProps {
  /** POV about to be deleted; null closes the dialog */
  povId: string | null;
  /** What the POV is called in the confirmation, e.g. "GW 13/12 · trận 2 - Hổ" */
  name: string;
  /** Called when the dialog closes */
  onClose: () => void;
  /** Called once the POV is deleted and the lists have refetched */
  onDeleted?: () => void;
}

/**
 * The confirmation a submitter passes before deleting their own POV. The Discord message stays and
 * the view log is kept; the page just says the POV was deleted.
 * @param povId - POV about to be deleted
 * @param name - What the POV is called
 * @param onClose - Called when the dialog closes
 * @param onDeleted - Called once the POV is deleted
 * @returns The confirmation dialog
 */
export function PovDeleteDialog({ povId, name, onClose, onDeleted }: PovDeleteDialogProps) {
  const remove = useDeletePov();

  return (
    <ConfirmDeleteDialog
      open={povId !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Xoá POV này?"
      submitLabel="Xoá POV"
      pendingLabel="Đang xoá..."
      fallbackError="Không xoá được POV, thử lại giúp mình."
      successMessage="Đã xoá POV."
      run={async () => {
        if (!povId) return;

        await remove.mutateAsync(povId);
        onDeleted?.();
      }}
    >
      <div className="text-sm">
        {`POV ${name} sẽ không còn hiện cho mọi người. Tin đã đăng trên Discord vẫn còn, nhưng mở ra sẽ báo POV đã bị xoá. Bạn nộp lại được POV mới cho trận này.`}
      </div>
    </ConfirmDeleteDialog>
  );
}

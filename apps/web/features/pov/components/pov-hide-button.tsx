"use client";

import { Eye, EyeOff } from "lucide-react";
import type { PovLabel } from "@guild/shared/schemas";

import { toastError, toastSuccess } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { useSessionRecovery } from "@/hooks/use-session-recovery";
import { ApiError } from "@/lib/api-client";
import { useSetPovHidden } from "../hooks/use-pov";

interface PovHideButtonProps {
  /** POV id */
  povId: string;
  /** Whether the POV is hidden now; owned by the page so the state badge reads the same value */
  hidden: boolean;
  /** Called with the POV's new label once the API confirmed the change */
  onLabelChange: (label: PovLabel) => void;
}

const FALLBACK_ERROR = "Không đổi được trạng thái POV, thử lại giúp mình.";

/**
 * The hide / show-again button for one POV. The label names what a press does, and the page keeps
 * showing the POV to the viewer either way. Rendered only with the POV Capability; the API refuses
 * anyone else regardless.
 * @param povId - POV id
 * @param hidden - Whether the POV is hidden now
 * @param onLabelChange - Receives the label the API returned
 * @returns The button
 */
export function PovHideButton({ povId, hidden, onLabelChange }: PovHideButtonProps) {
  const { mutateAsync, isPending } = useSetPovHidden();
  const recoverSession = useSessionRecovery();

  async function toggle() {
    const next = !hidden;

    try {
      const row = await mutateAsync({ id: povId, hidden: next });
      onLabelChange(row.label);
      toastSuccess(next ? "Đã ẩn POV." : "Đã hiện lại POV.");
    } catch (error) {
      if (recoverSession(error)) return;
      toastError(error instanceof ApiError ? error.message : FALLBACK_ERROR);
    }
  }

  return (
    <Button variant="ghost" disabled={isPending} onClick={toggle}>
      {hidden ? <Eye /> : <EyeOff />}
      {hidden ? "Hiện lại POV" : "Ẩn POV"}
    </Button>
  );
}

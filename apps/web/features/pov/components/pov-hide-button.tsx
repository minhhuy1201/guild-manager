"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

import { toastError, toastSuccess } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { useSessionRecovery } from "@/hooks/use-session-recovery";
import { ApiError } from "@/lib/api-client";
import { useSetPovHidden } from "../hooks/use-pov";

interface PovHideButtonProps {
  /** POV id */
  povId: string;
  /** Whether the POV is hidden when the page opens */
  initiallyHidden: boolean;
}

const FALLBACK_ERROR = "Không đổi được trạng thái POV, thử lại giúp mình.";

/**
 * The Admin's hide / show-again button for one POV. The label names what a press does, and the page
 * keeps showing the POV to the Admin either way. Rendered only for Admins; the API refuses anyone
 * else regardless.
 * @param povId - POV id
 * @param initiallyHidden - Whether the POV is hidden now
 * @returns The button
 */
export function PovHideButton({ povId, initiallyHidden }: PovHideButtonProps) {
  const [hidden, setHidden] = useState(initiallyHidden);
  const { mutateAsync, isPending } = useSetPovHidden();
  const recoverSession = useSessionRecovery();

  async function toggle() {
    const next = !hidden;

    try {
      await mutateAsync({ id: povId, hidden: next });
      setHidden(next);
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

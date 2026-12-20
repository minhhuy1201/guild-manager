"use client";

import { useMutation } from "@tanstack/react-query";

import { toastError } from "@/components/shared/toast";
import { switchGuild } from "../api/switch-guild";

/**
 * Switch the Guild an Admin manages: write the cookie, then reload the page in place.
 * A reload, not a refresh: it drops the TanStack Query cache and every Zustand store in one go, so
 * nothing of the previous Guild (a cached list, a half-edited draft) can reach the next one. The
 * cookie goes through a Route Handler, not a Server Action, so the reload cuts off no streamed render.
 * @returns The switch function and whether a switch is under way
 */
export function useSwitchGuild() {
  const mutation = useMutation({
    mutationFn: switchGuild,
    onSuccess: () => {
      window.location.reload();
    },
    onError: (error) => toastError(error.message),
  });

  return { switchGuild: mutation.mutate, isSwitching: mutation.isPending };
}

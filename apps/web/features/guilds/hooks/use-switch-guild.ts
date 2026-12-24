"use client";

import { useMutation } from "@tanstack/react-query";

import { toastError } from "@/components/shared/toast";
import { sectionPath } from "@/config/routes";
import { allowLeave } from "@/hooks/use-unsaved-work";
import { switchGuild } from "../api/switch-guild";

/**
 * Load the new Guild. A detail page's id belongs to the old Guild and answers 404 in the new one, so
 * it gives way to its feature's page; `replace` keeps the Back button from returning to that id.
 */
function loadNewGuild(): void {
  const { pathname } = window.location;
  const section = sectionPath(pathname);

  if (pathname === section) window.location.reload();
  else window.location.replace(section);
}

interface SwitchRequest {
  /** Slug of the Guild to manage */
  guildId: string;
  /** The user agreed to lose the page's unsaved changes */
  isLeaveConfirmed: boolean;
}

/**
 * Switch the Guild an Admin manages: write the cookie, then load the page again (`loadNewGuild`).
 * A full page load, not a refresh: it drops the TanStack Query cache and every Zustand store in one
 * go, so nothing of the previous Guild (a cached list, a half-edited draft) can reach the next one.
 * The cookie goes through a Route Handler, not a Server Action, so the load cuts off no streamed
 * render.
 *
 * A page with unsaved changes asks before calling either: once the cookie is written, every request
 * acts on the new Guild, so the question cannot wait for the browser's own.
 * @returns `switchGuild` for a clean page (a refusal toasts), `switchAndDiscard` after the user
 * confirmed (a refusal rejects, for the dialog to show) and whether a switch is under way
 */
export function useSwitchGuild() {
  const mutation = useMutation({
    mutationFn: ({ guildId }: SwitchRequest) => switchGuild(guildId),
    onSuccess: (_, { isLeaveConfirmed }) => {
      // Only now: a refused switch keeps the page, and its warning, as they were.
      if (isLeaveConfirmed) allowLeave();
      loadNewGuild();
    },
  });

  return {
    switchGuild: (guildId: string) =>
      mutation.mutate(
        { guildId, isLeaveConfirmed: false },
        { onError: (error) => toastError(error.message) }
      ),
    switchAndDiscard: (guildId: string) =>
      mutation.mutateAsync({ guildId, isLeaveConfirmed: true }),
    isSwitching: mutation.isPending,
  };
}

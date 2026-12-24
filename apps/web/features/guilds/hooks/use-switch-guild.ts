"use client";

import { useMutation } from "@tanstack/react-query";

import { toastError } from "@/components/shared/toast";
import { sectionPath } from "@/config/routes";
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

/**
 * Switch the Guild an Admin manages: write the cookie, then load the page again (`loadNewGuild`).
 * A full page load, not a refresh: it drops the TanStack Query cache and every Zustand store in one
 * go, so nothing of the previous Guild (a cached list, a half-edited draft) can reach the next one.
 * The cookie goes through a Route Handler, not a Server Action, so the load cuts off no streamed
 * render.
 * @returns The switch function and whether a switch is under way
 */
export function useSwitchGuild() {
  const mutation = useMutation({
    mutationFn: switchGuild,
    onSuccess: loadNewGuild,
    onError: (error) => toastError(error.message),
  });

  return { switchGuild: mutation.mutate, isSwitching: mutation.isPending };
}

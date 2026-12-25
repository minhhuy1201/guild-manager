"use client";

import { useEffect } from "react";

/** Screens holding unsaved changes right now. Read on demand, so nothing re-renders on it. */
let unsavedCount = 0;
/** Whether the user already agreed to lose the changes, so the browser must not ask again. */
let isLeaveAllowed = false;

/**
 * Say that this screen holds unsaved changes: the browser confirms a reload or a closed tab, and
 * `hasUnsavedWork` answers true for whoever is about to leave the page from elsewhere.
 * @param dirty - Whether there are edits the server has not seen
 */
export function useUnsavedWork(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;

    unsavedCount += 1;
    // A new draft is guarded again, whatever was agreed about an earlier one.
    isLeaveAllowed = false;

    /**
     * Turn the navigation into the browser's own confirmation.
     * @param event - The beforeunload event
     */
    function warn(event: BeforeUnloadEvent) {
      if (!isLeaveAllowed) event.preventDefault();
    }

    window.addEventListener("beforeunload", warn);

    return () => {
      unsavedCount -= 1;
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty]);
}

/** @returns Whether the page holds changes that leaving it would drop */
export function hasUnsavedWork(): boolean {
  return unsavedCount > 0;
}

/** Let the next page load through: the user already confirmed losing the changes. */
export function allowLeave(): void {
  isLeaveAllowed = true;
}

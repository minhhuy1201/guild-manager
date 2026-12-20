"use client";

import { useMutation } from "@tanstack/react-query";
import type {
  CreateGuestInput,
  UpdateGuestInput,
} from "@guild/shared/schemas";

import { useInvalidate } from "@/hooks/use-invalidate";
import { unwrapAction } from "@/lib/action-result";
import { createGuest, deleteGuest, updateGuest } from "../api/team-builder-api";

/** Payload for editing a Guest. */
export interface UpdateGuestVariables {
  /** Id of the Guest to edit */
  id: string;
  /** Fields to change */
  input: UpdateGuestInput;
}

// Every Guest write invalidates the "formation" topic: it refetches the Guest list and the formations
// a renamed or deleted Guest appears in. The formation draft lives in a store, so it survives.

/**
 * The add-Guest mutation.
 * @returns The TanStack mutation (use mutateAsync to catch backend errors)
 */
export function useCreateGuest() {
  const invalidate = useInvalidate("formation");

  return useMutation({
    mutationFn: (input: CreateGuestInput) =>
      createGuest(input).then(unwrapAction),
    onSuccess: invalidate,
  });
}

/**
 * The edit-Guest mutation.
 * @returns The TanStack mutation (use mutateAsync to catch backend errors)
 */
export function useUpdateGuest() {
  const invalidate = useInvalidate("formation");

  return useMutation({
    mutationFn: ({ id, input }: UpdateGuestVariables) =>
      updateGuest(id, input).then(unwrapAction),
    onSuccess: invalidate,
  });
}

/**
 * The delete-Guest mutation.
 * @returns The TanStack mutation (use mutateAsync to catch backend errors)
 */
export function useDeleteGuest() {
  const invalidate = useInvalidate("formation");

  return useMutation({
    mutationFn: (id: string) => deleteGuest(id).then(unwrapAction),
    onSuccess: invalidate,
  });
}

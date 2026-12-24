"use client";

import { useMutation, useQuery } from "@tanstack/react-query";

import { useInvalidate } from "@/hooks/use-invalidate";
import { fromAction } from "@/lib/action-result";
import { addBond, fetchOwnBonds, removeBond } from "../api/bonds-api";
import { bondKeys } from "../api/bonds-keys";

/**
 * Query the signed-in member's own Bonds.
 * @returns The TanStack query result
 */
export function useOwnBonds() {
  return useQuery({
    queryKey: bondKeys.own(),
    queryFn: fromAction(fetchOwnBonds),
    // The other member can declare or remove one at any time, so every opening reads again.
    staleTime: 0,
  });
}

/**
 * The declare mutation; it stays pending until the list has refetched.
 * @returns The TanStack mutation, taking the other member's id
 */
export function useAddBond() {
  const invalidate = useInvalidate("bond");
  const add = fromAction(addBond);

  return useMutation({
    // Only the id crosses into the Server Action: TanStack's second argument cannot be serialised.
    mutationFn: (characterId: string) => add(characterId),
    onSuccess: invalidate,
  });
}

/**
 * The remove mutation; it stays pending until the list has refetched.
 * @returns The TanStack mutation, taking the other member's id
 */
export function useRemoveBond() {
  const invalidate = useInvalidate("bond");
  const remove = fromAction(removeBond);

  return useMutation({
    mutationFn: (characterId: string) => remove(characterId),
    onSuccess: invalidate,
  });
}

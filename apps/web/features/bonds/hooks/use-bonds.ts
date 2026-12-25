"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import type { BondChange } from "@guild/shared/schemas";

import { useInvalidate } from "@/hooks/use-invalidate";
import { fromAction } from "@/lib/action-result";
import {
  addBond,
  fetchBondPairs,
  fetchMemberBonds,
  fetchOwnBonds,
  removeBond,
  saveMemberBonds,
} from "../api/bonds-api";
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
 * Query every Bond of the active Guild.
 * @param enabled - Whether there is a line-up to mark
 * @returns The TanStack query result
 */
export function useBondPairs(enabled: boolean) {
  return useQuery({
    queryKey: bondKeys.pairs(),
    queryFn: fromAction(fetchBondPairs),
    enabled,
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

/**
 * Query another member's Bonds.
 * @param characterId - The member
 * @returns The TanStack query result
 */
export function useMemberBonds(characterId: string) {
  return useQuery({
    queryKey: bondKeys.member(characterId),
    queryFn: fromAction(() => fetchMemberBonds(characterId)),
    // Dropped on close, so every opening waits for the list as it is now.
    gcTime: 0,
  });
}

/**
 * The save of another member's Bonds; it stays pending until every list has refetched.
 * @param characterId - The member
 * @returns The TanStack mutation, taking who to add and who to remove
 */
export function useSaveMemberBonds(characterId: string) {
  const invalidate = useInvalidate("bond");
  const save = fromAction(saveMemberBonds);

  return useMutation({
    mutationFn: (change: BondChange) => save(characterId, change),
    onSuccess: invalidate,
  });
}

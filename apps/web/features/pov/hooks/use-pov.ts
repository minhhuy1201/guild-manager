"use client";

import { useEffect, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { povDaysQuerySchema, povMineQuerySchema, type PovSubmit } from "@guild/shared/schemas";

import { useInvalidate } from "@/hooks/use-invalidate";
import { usePagedList } from "@/hooks/use-paged-list";
import { fromAction } from "@/lib/action-result";
import { povKeys } from "../api/pov-keys";
import {
  deletePov,
  fetchMyPovs,
  fetchPovDay,
  fetchPovDays,
  fetchPovInsight,
  openPov,
  setPovHidden,
  submitPov,
} from "../api/pov-api";

/**
 * One page of the caller's own POVs across every battle day, newest first. Page and size live in
 * the address.
 * @returns The paged list: query, pagination bar props and the page result
 */
export function useMyPovs() {
  return usePagedList({
    schema: povMineQuerySchema,
    queryKey: povKeys.mine,
    fetchPage: fromAction(fetchMyPovs),
  });
}

/**
 * The delete mutation; it stays pending until the lists have refetched.
 * @returns The TanStack mutation, taking the POV id
 */
export function useDeletePov() {
  const invalidate = useInvalidate("pov");
  const remove = fromAction(deletePov);

  return useMutation({
    mutationFn: (id: string) => remove(id),
    onSuccess: invalidate,
  });
}

/**
 * The Admin hide / show-again mutation; it stays pending until the lists have refetched.
 * @returns The TanStack mutation, taking the POV id and whether it should be hidden
 */
export function useSetPovHidden() {
  const invalidate = useInvalidate("pov");
  const setHidden = fromAction(setPovHidden);

  return useMutation({
    mutationFn: (input: { id: string; hidden: boolean }) => setHidden(input.id, input.hidden),
    onSuccess: invalidate,
  });
}

/**
 * One page of the started battle days, newest first, each with its POV count. Page and size live
 * in the address.
 * @returns The paged list: query, pagination bar props and the page result
 */
export function usePovDays() {
  return usePagedList({
    schema: povDaysQuerySchema,
    queryKey: povKeys.days,
    fetchPage: fromAction(fetchPovDays),
  });
}

/**
 * Query one battle day's POVs.
 * @param sessionId - Battle day id
 * @returns The TanStack query result (data is the day grouped by match)
 */
export function usePovDay(sessionId: string) {
  return useQuery({
    queryKey: povKeys.day(sessionId),
    queryFn: () => fromAction(fetchPovDay)(sessionId),
  });
}

/**
 * Query who viewed a POV. Off until `enabled`, so the log is read only when someone asks for it.
 * @param id - POV id
 * @param enabled - Whether to fetch, true while the Insight is open
 * @returns The TanStack query result (data is the viewer lines, latest first)
 */
export function usePovInsight(id: string, enabled: boolean) {
  return useQuery({
    queryKey: povKeys.insight(id),
    queryFn: () => fromAction(fetchPovInsight)(id),
    enabled,
  });
}

/**
 * The submit mutation; it stays pending until the day's list has refetched.
 * @returns The TanStack mutation, taking the match and link
 */
export function useSubmitPov() {
  const invalidate = useInvalidate("pov");
  const submit = fromAction(submitPov);

  return useMutation({
    mutationFn: (input: PovSubmit) => submit(input),
    onSuccess: invalidate,
  });
}

/**
 * Open a POV once per page visit. Opening logs a view on the server, so it is a write, not a
 * cached read: it fires from one effect guarded by a ref, which survives a re-render and
 * Strict Mode's second effect run alike.
 * @param id - POV id from the route
 * @returns The TanStack mutation; its data is the open result
 */
export function useOpenPov(id: string) {
  const openAction = fromAction(openPov);
  // Only the id crosses into the Server Action: TanStack adds its mutation context as a further
  // argument, and a QueryClient cannot be serialised.
  const open = useMutation({ mutationFn: (povId: string) => openAction(povId) });
  const openedId = useRef<string | null>(null);
  const { mutate } = open;

  useEffect(() => {
    if (openedId.current === id) return;
    openedId.current = id;
    mutate(id);
  }, [id, mutate]);

  return open;
}

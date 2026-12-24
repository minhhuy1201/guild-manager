"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Capability } from "@guild/shared/enums";
import { can } from "@guild/shared/lib";

import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isInActiveGuild, useSession } from "@/features/auth";
import { PovDaysList } from "./pov-days-list";
import { PovMineList } from "./pov-mine-list";
import { PovSubmitButton } from "./pov-submit-button";

type PovFilter = "all" | "mine";

/** The search parameter holding the open tab; absent means "Tất cả" for someone with the POV Capability, "Của tôi" otherwise. */
const VIEW_PARAM = "view";

const LIST_SKELETON = (
  <div className="flex flex-col gap-3">
    <Skeleton className="h-16 w-full" />
    <Skeleton className="h-16 w-full" />
  </div>
);

/**
 * The started battle days, newest first, each with its POV count, and the caller's own POVs.
 *
 * Only the tabs read the address, so only they sit inside the `Suspense` boundary Next requires
 * around `useSearchParams` (as on the settings screen).
 * @returns The list screen
 */
export function PovListScreen() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        banner="pov"
        title="POV"
        description="Xem lại POV của từng trận, hoặc nộp POV của bạn."
      />

      <Suspense fallback={LIST_SKELETON}>
        <PovListTabs />
      </Suspense>
    </div>
  );
}

/**
 * The tab strip and the open tab's list. The open tab lives in the address (`?view=mine`), so a
 * reload or Back from a POV keeps it. Switching tab replaces the history entry and drops every other
 * parameter: a page or filter never carries over to a list it does not belong to.
 * @returns The tabs and the list
 */
function PovListTabs() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { data: actor, isPending } = useSession();
  const seesAll = actor ? can(actor, Capability.POV) : false;
  const filter: PovFilter = seesAll && searchParams.get(VIEW_PARAM) !== "mine" ? "all" : "mine";

  /**
   * Open another tab by rewriting the address.
   * @param next - The tab to open
   */
  function selectTab(next: PovFilter) {
    const href = next === "mine" ? `${pathname}?${VIEW_PARAM}=mine` : pathname;
    router.replace(href, { scroll: false });
  }

  // Wait for the session: it decides the tab, so neither a granted user nor a member sees the wrong list first.
  if (isPending) return LIST_SKELETON;

  return (
    <div className="flex flex-col gap-4">
      <Tabs value={filter} onValueChange={(value) => selectTab(value as PovFilter)}>
        <TabsList>
          {seesAll && <TabsTrigger value="all">Tất cả</TabsTrigger>}
          <TabsTrigger value="mine">Của tôi</TabsTrigger>
        </TabsList>
      </Tabs>
      {filter === "mine" ? (
        <>
          {actor && isInActiveGuild(actor) && (
            <div className="flex justify-end">
              <PovSubmitButton />
            </div>
          )}
          <PovMineList />
        </>
      ) : (
        <PovDaysList />
      )}
    </div>
  );
}

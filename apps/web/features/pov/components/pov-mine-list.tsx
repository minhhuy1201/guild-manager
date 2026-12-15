"use client";

import { useState } from "react";
import { Video } from "lucide-react";

import { DeleteAction } from "@/components/shared/action-buttons";
import { EmptyState } from "@/components/shared/empty-state";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { Skeleton } from "@/components/ui/skeleton";
import { combineQueries } from "@/lib/query-group";
import { useMyPovs } from "../hooks/use-pov";
import { mineLine } from "../lib/pov-text";
import { PovDeleteDialog } from "./pov-delete-dialog";
import { PovRowItem } from "./pov-row-item";

interface DeleteTarget {
  id: string;
  name: string;
}

/**
 * The "POV của tôi" list: the caller's current POVs across every battle day, newest first. One an
 * Admin hid keeps its row with a badge but cannot be opened; it can still be deleted.
 * @returns The list
 */
export function PovMineList() {
  const mine = useMyPovs();
  const [target, setTarget] = useState<DeleteTarget | null>(null);
  const state = combineQueries([mine], "Không tải được POV của bạn.");
  const povs = mine.data ?? [];

  return (
    <>
      <QueryBoundary state={state} skeleton={<Skeleton className="h-16 w-full" />}>
        {povs.length === 0 ? (
          <EmptyState message="Bạn chưa nộp POV nào." icon={<Video className="size-6" />} />
        ) : (
          <ul className="flex flex-col gap-3">
            {povs.map((pov) => {
              const name = mineLine(pov);

              return (
                <PovRowItem
                  key={pov.id}
                  pov={pov}
                  isLinked={pov.label !== "HIDDEN"}
                  caption={pov.matchLabel}
                  trailing={
                    <DeleteAction
                      label={`Xoá POV ${name}`}
                      onClick={() => setTarget({ id: pov.id, name })}
                    />
                  }
                />
              );
            })}
          </ul>
        )}
      </QueryBoundary>

      <PovDeleteDialog
        povId={target?.id ?? null}
        name={target?.name ?? ""}
        onClose={() => setTarget(null)}
      />
    </>
  );
}

"use client";

import { useState } from "react";
import { Plane } from "lucide-react";
import type { Leave } from "@guild/shared/schemas";

import { DataTableFrame } from "@/components/shared/data-table-frame";
import { TableBodyState } from "@/components/shared/table-body-state";
import { Button } from "@/components/ui/button";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { isVisitingGuild, useSession } from "@/features/auth";
import { combineQueries } from "@/lib/query-group";
import { useCharacters } from "../hooks/use-attendance";
import { useLeaves } from "../hooks/use-leaves";
import { formatLeaveRange } from "../lib/leave-label";
import { CancelLeaveDialog } from "./cancel-leave-dialog";
import { LeaveDialog } from "./leave-dialog";

/** Header column count: member, dates, reason, filer, actions. */
const COLUMN_COUNT = 5;

/**
 * The admin's view of every active or upcoming leave, with the means to file one on a member's
 * behalf or cancel one.
 * @returns The panel
 */
export function LeavePanel() {
  const [isOpen, setIsOpen] = useState(false);
  const { data: session } = useSession();
  const leavesQuery = useLeaves();
  const charactersQuery = useCharacters();
  const { data: characters } = charactersQuery;
  const [cancelling, setCancelling] = useState<Leave | null>(null);

  // A character of another Guild is not one the picker lists, so it must not arrive preselected.
  const ownCharacterId =
    session && !isVisitingGuild(session) ? (session.character?.id ?? null) : null;

  const nameOf = new Map((characters ?? []).map((c) => [c.id, c.name]));
  // Characters count too: without them the name columns are only dashes.
  const state = combineQueries(
    [leavesQuery, charactersQuery],
    "Không tải được danh sách nghỉ phép."
  );

  /**
   * Who filed a leave, as the table shows it.
   * @param filerId - Character of the filer; null when a rescue admin without a character did
   * @returns The character's name, "Admin" for a rescue admin, "—" for a character since removed
   */
  function filerName(filerId: string | null): string {
    if (filerId === null) return "Admin";

    return nameOf.get(filerId) ?? "—";
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Các lần nghỉ chưa huỷ và chưa kết thúc của cả bang.
        </p>
        <Button type="button" onClick={() => setIsOpen(true)}>
          <Plane />
          Khai hộ
        </Button>
      </div>

      <DataTableFrame>
        <TableHeader>
          <TableRow>
            <TableHead>Thành viên</TableHead>
            <TableHead>Khoảng ngày</TableHead>
            <TableHead>Lý do</TableHead>
            <TableHead>Người khai</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableBodyState
            state={state}
            columns={COLUMN_COUNT}
            rows={leavesQuery.data ?? []}
            emptyMessage="Chưa có ai khai nghỉ."
            renderRow={(leave) => (
              <TableRow key={leave.id}>
                <TableCell className="font-medium">
                  {nameOf.get(leave.characterId) ?? "—"}
                </TableCell>
                <TableCell>
                  {formatLeaveRange(leave.startDate, leave.endDate)}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {leave.reason ?? ""}
                </TableCell>
                <TableCell>{filerName(leave.createdByCharacterId)}</TableCell>
                <TableCell className="text-right">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCancelling(leave)}
                  >
                    Huỷ
                  </Button>
                </TableCell>
              </TableRow>
            )}
          />
        </TableBody>
      </DataTableFrame>

      <CancelLeaveDialog
        leave={cancelling}
        memberName={cancelling ? (nameOf.get(cancelling.characterId) ?? "—") : ""}
        onClose={() => setCancelling(null)}
      />
      <LeaveDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        canManageOthers
        ownCharacterId={ownCharacterId}
        characters={characters ?? []}
      />
    </>
  );
}

"use client";

import { useState } from "react";
import { Eye } from "lucide-react";

import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import { combineQueries } from "@/lib/query-group";
import { usePovInsight } from "../hooks/use-pov";

interface PovInsightButtonProps {
  /** POV id */
  povId: string;
}

/**
 * The "Insight" button of a POV and the summary it opens: one row per viewer with how often and
 * when last, latest first. Rendered only for the submitter and Admins; the API refuses anyone else
 * regardless.
 * @param povId - POV id
 * @returns The button with its dialog
 */
export function PovInsightButton({ povId }: PovInsightButtonProps) {
  const [open, setOpen] = useState(false);
  const insight = usePovInsight(povId, open);
  const state = combineQueries([insight], "Không tải được Insight.");
  const lines = insight.data?.lines ?? [];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" />}>
        <Eye />
        Insight
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Insight</DialogTitle>
          <DialogDescription>Ai đã mở POV này, người xem gần nhất ở trên.</DialogDescription>
        </DialogHeader>
        {state.isError && <ErrorState message={state.errorMessage} onRetry={state.refetch} />}
        {!state.isError && state.isPending && <Skeleton className="h-24 w-full" />}
        {!state.isError && !state.isPending && lines.length === 0 && (
          <p className="text-sm text-muted-foreground">Chưa có ai xem POV này.</p>
        )}
        {!state.isError && !state.isPending && lines.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Người xem</TableHead>
                <TableHead className="text-right">Số lần</TableHead>
                <TableHead>Gần nhất</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.map((line) => (
                <TableRow key={`${line.viewerName}-${line.lastViewedAt}`}>
                  <TableCell>{line.viewerName}</TableCell>
                  <TableCell className="text-right">{line.views}</TableCell>
                  <TableCell>{formatDateTime(line.lastViewedAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DialogContent>
    </Dialog>
  );
}

"use client";

import Link from "next/link";
import { Video } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { SessionLabel, sessionTintClass } from "@/components/shared/session-label";
import { TablePaginationBar } from "@/components/shared/table-pagination-bar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { povDayPath } from "@/config/routes";
import { formatDayMonth } from "@/lib/format";
import { combineQueries } from "@/lib/query-group";
import { cn } from "@/lib/utils";
import { usePovDays } from "../hooks/use-pov";
import { PovDayFilters } from "./pov-day-filters";

/**
 * The "Tất cả" list: one page of the started battle days, newest first, each with its POV count and
 * linking to its page, over the pagination bar.
 * @returns The list
 */
export function PovDaysList() {
  const days = usePovDays();
  const state = combineQueries([days.result], "Không tải được danh sách ngày đánh.");
  const items = days.result.data?.items ?? [];

  const emptyMessage = days.isFiltered
    ? "Không ngày đánh nào khớp bộ lọc."
    : "Chưa có ngày đánh nào bắt đầu.";

  return (
    <div className="flex flex-col gap-4">
      <PovDayFilters
        value={days.query}
        onChange={days.setFilters}
        onClear={days.clearFilters}
        isFiltered={days.isFiltered}
      />
      <QueryBoundary state={state} skeleton={<Skeleton className="h-16 w-full" />}>
        <div className="flex flex-col gap-4">
          {items.length === 0 && days.isPastEnd ? (
            <Skeleton className="h-16 w-full" />
          ) : items.length === 0 ? (
            <EmptyState message={emptyMessage} icon={<Video className="size-6" />} />
          ) : (
            <ul className="flex flex-col gap-3">
              {items.map((day) => (
                <li key={day.sessionId}>
                  <Card
                    className={cn(
                      "relative transition-colors duration-[var(--duration-fast)] hover:bg-foreground/5 focus-within:ring-3 focus-within:ring-ring/50",
                      sessionTintClass(day.isGuildWar)
                    )}
                  >
                    <CardContent className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <Link href={povDayPath(day.sessionId)} className="hover:underline">
                          <span className="absolute inset-0 rounded-container" />
                          <SessionLabel session={day} />
                        </Link>
                        <span className="text-xs text-muted-foreground">
                          {[day.opponent ? `VS: ${day.opponent}` : null, formatDayMonth(day.dateTime)]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </div>
                      <Badge
                        variant={day.povCount === 0 ? "outline" : "secondary"}
                        className={cn("shrink-0", day.povCount === 0 && "text-muted-foreground")}
                      >
                        {day.povCount} POV
                      </Badge>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
          <TablePaginationBar
            {...days.pagination}
            itemLabel="ngày đánh"
            pageSizeId="pov-days-page-size"
          />
        </div>
      </QueryBoundary>
    </div>
  );
}

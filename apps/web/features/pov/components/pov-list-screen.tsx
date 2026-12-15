"use client";

import { useState } from "react";
import Link from "next/link";
import { Video } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { SessionLabel, sessionTintClass } from "@/components/shared/session-label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { povDayPath } from "@/config/routes";
import { formatDayMonth } from "@/lib/format";
import { combineQueries } from "@/lib/query-group";
import { cn } from "@/lib/utils";
import { usePovDays } from "../hooks/use-pov";
import { PovMineList } from "./pov-mine-list";

type PovFilter = "all" | "mine";

/**
 * The started battle days, newest first, each with its POV count.
 * @returns The list screen
 */
export function PovListScreen() {
  const daysQuery = usePovDays();
  const state = combineQueries([daysQuery], "Không tải được danh sách ngày đánh.");
  const days = daysQuery.data ?? [];
  const [filter, setFilter] = useState<PovFilter>("all");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        banner="pov"
        title="POV"
        description="Xem lại POV của từng trận, hoặc nộp POV của bạn."
      />

      <QueryBoundary
        state={state}
        skeleton={
          <div className="flex flex-col gap-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        }
      >
        <div className="flex flex-col gap-4">
        <Tabs value={filter} onValueChange={(value) => setFilter(value as PovFilter)}>
          <TabsList>
            <TabsTrigger value="all">Tất cả</TabsTrigger>
            <TabsTrigger value="mine">Của tôi</TabsTrigger>
          </TabsList>
        </Tabs>
        {filter === "mine" ? (
          <PovMineList days={days} />
        ) : days.length === 0 ? (
          <EmptyState message="Chưa có ngày đánh nào bắt đầu." icon={<Video className="size-6" />} />
        ) : (
          <ul className="flex flex-col gap-3">
            {days.map((day) => (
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
        </div>
      </QueryBoundary>
    </div>
  );
}

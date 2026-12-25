"use client";

import { PageHeader } from "@/components/shared/page-header";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ROUTES } from "@/config/routes";
import { combineQueries } from "@/lib/query-group";
import { usePovDay } from "../hooks/use-pov";
import { PovRowItem } from "./pov-row-item";

interface PovDayScreenProps {
  /** Battle day id from the route */
  sessionId: string;
}

/** Placeholder shaped like the match blocks and POV rows it stands in for. */
function DaySkeleton() {
  return (
    <div className="flex flex-col gap-4">
      {[1, 2].map((block) => (
        <Card key={block}>
          <CardHeader>
            <Skeleton className="h-6 w-32" />
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Skeleton className="h-11 w-full rounded-inner" />
            <Skeleton className="h-11 w-full rounded-inner" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/**
 * One battle day: its POVs grouped by match.
 * @param sessionId - Battle day id
 * @returns The day screen
 */
export function PovDayScreen({ sessionId }: PovDayScreenProps) {
  const dayQuery = usePovDay(sessionId);
  const state = combineQueries([dayQuery], "Không tải được POV của ngày này.");
  const detail = dayQuery.data;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        banner="pov"
        title={detail ? detail.day.label : "POV"}
        description="Xem POV của từng trận."
      />

      <QueryBoundary
        state={state}
        skeleton={<DaySkeleton />}
        notFoundBack={{ href: ROUTES.pov, label: "Về danh sách POV" }}
      >
        {detail && (
          <>
            {detail.matches.map((match) =>
              match.povs.length === 0 ? (
                <p key={match.matchIndex} className="px-1 text-sm text-muted-foreground">
                  Trận {match.matchIndex} · chưa có POV
                </p>
              ) : (
                <Card key={match.matchIndex}>
                  <CardHeader className="flex-row items-center justify-between gap-3">
                    <h2 className="font-heading text-lg">Trận {match.matchIndex}</h2>
                    <Badge variant="secondary">{match.povs.length} POV</Badge>
                  </CardHeader>
                  <CardContent>
                    <ul className="flex flex-col gap-2">
                      {match.povs.map((pov) => (
                        <PovRowItem key={pov.id} pov={pov} />
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )
            )}
          </>
        )}
      </QueryBoundary>
    </div>
  );
}

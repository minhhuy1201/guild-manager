"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, EyeOff, Replace, Trash2 } from "lucide-react";
import { GuildRole } from "@guild/shared/enums";
import type { PovOpenResult } from "@guild/shared/schemas";

import { EmptyState } from "@/components/shared/empty-state";
import { GuildClassIcon } from "@/components/shared/guild-class-icon";
import { PageHeader } from "@/components/shared/page-header";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ROUTES, povDayPath, povPath } from "@/config/routes";
import { useSession } from "@/features/auth";
import { combineQueries } from "@/lib/query-group";
import { cn } from "@/lib/utils";
import { useOpenPov, usePovDay } from "../hooks/use-pov";
import { PovDeleteDialog } from "./pov-delete-dialog";
import { PovHideButton } from "./pov-hide-button";
import { PovInsightButton } from "./pov-insight-button";
import { linkHost, mineMatchLabel, povLine, submitterLine } from "../lib/pov-text";
import { PovLabelBadge } from "./pov-label-badge";
import { PovTeamChip } from "./pov-team-chip";

interface PovScreenProps {
  /** POV id from the route */
  id: string;
}

interface ClosedView {
  icon: ReactNode;
  text: string;
}

const CLOSED_VIEW: Record<Exclude<PovOpenResult["status"], "OK">, ClosedView> = {
  HIDDEN: { icon: <EyeOff />, text: "POV này đã bị Admin ẩn." },
  DELETED: { icon: <Trash2 />, text: "POV này đã bị xoá." },
  REPLACED: { icon: <Replace />, text: "POV này đã bị thay bằng một POV mới." },
};

/**
 * The back button at the top of the content. A closed POV carries no battle day, so it goes to the
 * POV list instead.
 * @param href - Where it goes
 * @param children - Its label
 * @returns The link styled as a ghost button
 */
function BackButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "self-start")}>
      <ArrowLeft />
      {children}
    </Link>
  );
}

/**
 * What an opened POV shows: the page title naming the match, the player or the link block, and
 * the submitter bar with the actions the viewer may take.
 * @param result - A successful open
 * @returns The header and content
 */
function OpenedPov({ result }: { result: Extract<PovOpenResult, { status: "OK" }> }) {
  const { pov, url, embedUrl } = result;
  const { data: session } = useSession();
  const router = useRouter();
  const dayQuery = usePovDay(pov.sessionId);
  const [deleting, setDeleting] = useState(false);
  const isAdmin = session?.role === GuildRole.ADMIN;
  const canSeeInsight = pov.isMine || isAdmin;
  // The title is context, not the point of the page: until the day loads (or if it fails) the player still shows.
  const title = dayQuery.data ? mineMatchLabel(dayQuery.data.day, pov) : "POV";

  return (
    <>
      <PageHeader banner="pov" title={title} />
      <BackButton href={povDayPath(pov.sessionId)}>Về các POV của ngày này</BackButton>
      {embedUrl ? (
        <iframe
          src={embedUrl}
          title={`POV ${povLine(pov)}`}
          className="aspect-video w-full rounded-container border border-border"
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <ExternalLink aria-hidden className="size-5 shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground">POV này nằm ở trang ngoài</p>
                <p className="truncate font-medium">{linkHost(url)}</p>
              </div>
            </div>
            <a href={url} target="_blank" rel="noopener noreferrer" className={buttonVariants()}>
              <ExternalLink />
              Mở link
            </a>
          </CardContent>
        </Card>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <GuildClassIcon guildClass={pov.guildClass} />
          <p className="font-medium">{submitterLine(pov)}</p>
          <PovTeamChip teamNumber={pov.teamNumber} teamName={pov.teamName} />
          {pov.label !== "VISIBLE" && <PovLabelBadge label={pov.label} />}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {canSeeInsight && <PovInsightButton povId={pov.id} />}
          {isAdmin && <PovHideButton povId={pov.id} initiallyHidden={pov.label === "HIDDEN"} />}
        </div>
      </div>
      {pov.isMine && (
        <div className="flex border-t border-border pt-3">
          <Button variant="destructive" onClick={() => setDeleting(true)}>
            <Trash2 />
            Xoá POV
          </Button>
          <PovDeleteDialog
            povId={deleting ? pov.id : null}
            name={povLine(pov)}
            onClose={() => setDeleting(false)}
            onDeleted={() => router.replace(povDayPath(pov.sessionId))}
          />
        </div>
      )}
    </>
  );
}

/**
 * The block for a POV that cannot be opened: an icon, one sentence, and the way back.
 * @param result - The closed open result
 * @returns The status block
 */
function ClosedPov({ result }: { result: Exclude<PovOpenResult, { status: "OK" }> }) {
  const { icon, text } = CLOSED_VIEW[result.status];

  return (
    <>
      <BackButton href={ROUTES.pov}>Về danh sách POV</BackButton>
      <Card>
        <CardContent>
          <EmptyState
            message={text}
            icon={icon}
            action={
              result.status === "REPLACED" && result.currentPovId ? (
                <Link href={povPath(result.currentPovId)} className={buttonVariants()}>
                  Xem POV đang hiện
                </Link>
              ) : undefined
            }
          />
        </CardContent>
      </Card>
    </>
  );
}

/**
 * The page of one POV, the target of the Discord "Xem POV" button. Opening it logs one view; the
 * link comes back only when the POV may be opened, otherwise a sentence says why.
 * @param id - POV id
 * @returns The POV screen
 */
export function PovScreen({ id }: PovScreenProps) {
  const open = useOpenPov(id);
  const state = combineQueries(
    [
      {
        // Idle is the render before the opening effect fires; it still reads as loading.
        isPending: open.isPending || open.isIdle,
        isError: open.isError,
        error: open.error,
        refetch: () => open.mutateAsync(id),
      },
    ],
    "Không mở được POV."
  );
  const result = open.data;

  return (
    <div className="flex flex-col gap-4">
      {result?.status !== "OK" && <PageHeader banner="pov" title="POV" />}

      <QueryBoundary state={state} skeleton={<Skeleton className="aspect-video w-full rounded-container" />}>
        {result?.status === "OK" && <OpenedPov result={result} />}
        {result && result.status !== "OK" && <ClosedPov result={result} />}
      </QueryBoundary>
    </div>
  );
}

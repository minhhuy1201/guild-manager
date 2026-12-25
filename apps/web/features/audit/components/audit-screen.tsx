"use client";

import { GuildRole } from "@guild/shared/enums";

import { DataTableFrame } from "@/components/shared/data-table-frame";
import { PageHeader } from "@/components/shared/page-header";
import { TableBodyState } from "@/components/shared/table-body-state";
import { TablePaginationBar } from "@/components/shared/table-pagination-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSession } from "@/features/auth";
import { combineQueries } from "@/lib/query-group";
import { useAuditLog } from "../hooks/use-audit";
import { dayHeadings } from "../lib/audit-day";
import { AUDIT_COLUMN_COUNT, AuditEntryRow } from "./audit-entry-row";
import { AuditFilters } from "./audit-filters";

/**
 * The "Nhật ký": every write of an Admin, Guild Leader or Manager, every refusal and every Guild move
 * at sign-in, newest first, paged and filterable. An Admin reads every Guild and may filter by it; a
 * Guild Leader reads their own Guild's.
 * @returns The page
 */
export function AuditScreen() {
  const log = useAuditLog();
  const { data: session } = useSession();
  const state = combineQueries([log.result], "Không tải được nhật ký.");
  const entries = log.result.data?.items ?? [];
  const guilds = session?.role === GuildRole.ADMIN ? session.guilds : [];
  const headings = dayHeadings(entries, new Date());

  const emptyMessage = log.isFiltered
    ? "Không dòng nhật ký nào khớp bộ lọc."
    : "Nhật ký chưa có dòng nào.";

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        banner="settings"
        title="Nhật ký"
        description="Ai đã làm gì, ở bang nào, lúc nào. Dòng cũ hơn một năm tự xoá."
      />
      <AuditFilters
        value={log.query}
        onChange={log.setFilters}
        onClear={log.clearFilters}
        isFiltered={log.isFiltered}
        guilds={guilds}
      />
      <div className="flex flex-col gap-4">
        {entries.length === 0 && log.isPastEnd ? (
          <Skeleton className="h-16 w-full" />
        ) : (
          <DataTableFrame>
            <TableHeader>
              <TableRow>
                <TableHead>Lúc</TableHead>
                <TableHead>Người làm</TableHead>
                <TableHead>Bang</TableHead>
                <TableHead>Hành động</TableHead>
                <TableHead>Kết quả</TableHead>
                <TableHead>
                  <span className="sr-only">Chi tiết</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableBodyState
                state={state}
                columns={AUDIT_COLUMN_COUNT}
                rows={entries}
                renderRow={(entry) => (
                  <AuditEntryRow
                    key={entry.id}
                    entry={entry}
                    guilds={session?.guilds ?? []}
                    dayHeading={headings.get(entry.id)}
                  />
                )}
                emptyMessage={emptyMessage}
              />
            </TableBody>
          </DataTableFrame>
        )}
        <TablePaginationBar {...log.pagination} itemLabel="dòng" pageSizeId="audit-page-size" />
      </div>
    </div>
  );
}

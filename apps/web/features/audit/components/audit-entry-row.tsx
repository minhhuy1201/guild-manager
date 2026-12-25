"use client";

import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  AUDIT_RESULT_LABEL,
  AUDIT_SOURCE_LABEL,
  AuditResult,
  GUILD_ROLE_LABEL,
} from "@guild/shared/enums";
import type { AuditEntryView, GuildSummary } from "@guild/shared/schemas";

import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { auditActionLabel } from "../lib/audit-action-label";
import { formatAuditTime } from "../lib/audit-day";
import { AuditEntryDetails } from "./audit-entry-details";

/** Columns of the log table, one more than the header names for the expand control. */
export const AUDIT_COLUMN_COUNT = 6;

interface AuditEntryRowProps {
  entry: AuditEntryView;
  guilds: GuildSummary[];
  /** The day this entry opens, shown as a row above it */
  dayHeading?: string;
}

/**
 * One entry: what time, who, which Guild, what, and how it ended, with a button opening what was sent
 * and what changed in a second row.
 * @param entry - The entry
 * @param guilds - Guilds the details may name
 * @param dayHeading - The day this entry opens, if it opens one
 * @returns The row, with its heading row above and its details row while open
 */
export function AuditEntryRow({ entry, guilds, dayHeading }: AuditEntryRowProps) {
  const [isOpen, setIsOpen] = useState(false);
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  const label = auditActionLabel(entry.action);

  return (
    <Fragment>
      {dayHeading && (
        <TableRow>
          <TableCell colSpan={AUDIT_COLUMN_COUNT} className="bg-muted/60 font-semibold">
            {dayHeading}
          </TableCell>
        </TableRow>
      )}
      <TableRow>
        <TableCell className="whitespace-nowrap">{formatAuditTime(entry.at)}</TableCell>
        <TableCell>
          <div className="font-medium">{entry.actorName}</div>
          <div className="text-xs text-muted-foreground">
            {GUILD_ROLE_LABEL[entry.actorRole]} · {AUDIT_SOURCE_LABEL[entry.source]}
          </div>
        </TableCell>
        <TableCell>{entry.guildName ?? "Cả liên đoàn"}</TableCell>
        <TableCell>
          {label && <div className="font-medium">{label}</div>}
          <div
            className={cn("font-mono text-xs break-all", label && "text-muted-foreground")}
          >
            {entry.action}
          </div>
        </TableCell>
        <TableCell>
          <StatusBadge tone={entry.result === AuditResult.DENIED ? "danger" : "success"}>
            {AUDIT_RESULT_LABEL[entry.result]}
          </StatusBadge>
        </TableCell>
        <TableCell>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={isOpen}
            onClick={() => setIsOpen((open) => !open)}
          >
            <Chevron />
            Chi tiết
          </Button>
        </TableCell>
      </TableRow>
      {isOpen && (
        <TableRow>
          <TableCell colSpan={AUDIT_COLUMN_COUNT}>
            <AuditEntryDetails entry={entry} guilds={guilds} />
          </TableCell>
        </TableRow>
      )}
    </Fragment>
  );
}

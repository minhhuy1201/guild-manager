import type { AuditEntryView, GuildSummary } from "@guild/shared/schemas";

import { describeAuditChange } from "../lib/audit-change";

interface AuditEntryDetailsProps {
  entry: AuditEntryView;
  /** Guilds to name a moved member's Guild with */
  guilds: GuildSummary[];
}

/**
 * What an entry holds beyond its row: the Discord ID of the doer, what was acted on, the data sent,
 * and the change in words, or the raw before and after when the data has another shape.
 * @param entry - The entry
 * @param guilds - Guilds to name a moved member's Guild with
 * @returns The details block
 */
export function AuditEntryDetails({ entry, guilds }: AuditEntryDetailsProps) {
  const change = describeAuditChange(entry.before, entry.after, guilds);
  const rawChange = change
    ? []
    : [
        { title: "Trước", value: entry.before },
        { title: "Sau", value: entry.after },
      ];
  const blocks = [{ title: "Dữ liệu gửi lên", value: entry.payload }, ...rawChange].filter(
    (block) => block.value !== null && block.value !== undefined
  );

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">Discord ID: {entry.actorDiscordId}</p>
      {entry.targetId && (
        <p className="text-sm break-all text-muted-foreground">Mã đối tượng: {entry.targetId}</p>
      )}
      {change && (
        <div>
          <h3 className="mb-1 text-sm font-semibold">{change.title}</h3>
          <ul className="text-sm break-words whitespace-normal">
            {change.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {!change && blocks.length === 0 && (
        <p className="text-sm text-muted-foreground">Không có dữ liệu kèm theo.</p>
      )}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {blocks.map((block) => (
          <div key={block.title} className="min-w-0">
            <h3 className="mb-1 text-sm font-semibold">{block.title}</h3>
            <pre className="max-h-64 overflow-auto rounded-inner bg-muted/60 p-2 text-xs whitespace-pre-wrap break-all">
              {JSON.stringify(block.value, null, 2)}
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
}

import type { AuditEntryView } from "@guild/shared/schemas";

interface AuditEntryDetailsProps {
  entry: AuditEntryView;
}

/**
 * What an entry holds beyond its row: the Discord ID of the doer, the data sent, and the member
 * before and after a change.
 * @param entry - The entry
 * @returns The details block
 */
export function AuditEntryDetails({ entry }: AuditEntryDetailsProps) {
  const blocks = [
    { title: "Dữ liệu gửi lên", value: entry.payload },
    { title: "Trước", value: entry.before },
    { title: "Sau", value: entry.after },
  ].filter((block) => block.value !== null && block.value !== undefined);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">Discord ID: {entry.actorDiscordId}</p>
      {blocks.length === 0 && (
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

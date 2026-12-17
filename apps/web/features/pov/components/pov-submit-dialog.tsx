"use client";

import { useState } from "react";
import { Send } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { MutationDialogShell } from "@/components/shared/mutation-dialog";
import { MutationForm } from "@/components/shared/mutation-form";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { toastError } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { combineQueries } from "@/lib/query-group";
import { usePovMatches, useSubmitPov } from "../hooks/use-pov";
import { POV_NOT_POSTED_TEXT } from "../lib/pov-text";

const LINK_ID = "pov-link";

interface PovSubmitDialogProps {
  /** Whether the dialog is open */
  open: boolean;
  /** Called when the dialog wants to open or close */
  onOpenChange: (open: boolean) => void;
}

/**
 * The dialog that submits the member's POV for one of the recent matches. It loads the match list
 * itself. The server owns the rules (match started, link valid); a refusal stays in the form. A POV
 * saved but not posted to Discord closes the dialog and says so in a warning toast, since the POV
 * itself was saved.
 * @param open - Whether the dialog is open
 * @param onOpenChange - Called when the dialog wants to open or close
 * @returns The dialog
 */
export function PovSubmitDialog({ open, onOpenChange }: PovSubmitDialogProps) {
  return (
    // The shell mounts the body only while open, so every visit starts from an empty form.
    <MutationDialogShell open={open} onOpenChange={onOpenChange}>
      <PovSubmitForm onDone={() => onOpenChange(false)} />
    </MutationDialogShell>
  );
}

interface PovSubmitFormProps {
  /** Called once the POV is saved */
  onDone: () => void;
}

/**
 * The form body, split out so its state is created fresh on each open.
 * @param props - See `PovSubmitFormProps`
 * @returns The form
 */
function PovSubmitForm({ onDone }: PovSubmitFormProps) {
  const matchesQuery = usePovMatches();
  const [choiceKey, setChoiceKey] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const submit = useSubmitPov();
  const state = combineQueries([matchesQuery], "Không tải được danh sách trận.");
  const matches = matchesQuery.data ?? [];
  const choice = matches.find((match) => keyOf(match) === choiceKey);

  /** Send the POV; a POV saved but not posted raises the warning, the form's success toast still says it was saved. */
  async function run() {
    if (!choice) throw new Error("Chọn một trận trước khi nộp.");
    const outcome = await submit.mutateAsync({
      sessionId: choice.sessionId,
      matchIndex: choice.matchIndex,
      url: url.trim(),
    });
    if (!outcome.posted) toastError(POV_NOT_POSTED_TEXT[outcome.reason]);
  }

  return (
    <MutationForm
      title="Nộp POV"
      submitLabel="Nộp POV"
      pendingLabel="Đang nộp..."
      submitIcon={<Send />}
      fallbackError="Không nộp được POV, thử lại giúp mình."
      successMessage="Đã nộp POV."
      onDone={onDone}
      run={run}
    >
      <QueryBoundary state={state} skeleton={<Skeleton className="h-24 w-full" />}>
        {matches.length === 0 ? (
          <EmptyState message="Chưa có trận nào để nộp POV." />
        ) : (
          <div
            role="group"
            aria-label="Trận"
            className="flex max-h-64 flex-col gap-2 overflow-y-auto"
          >
            {matches.map((match) => (
              <Button
                key={keyOf(match)}
                type="button"
                variant={choiceKey === keyOf(match) ? "default" : "outline"}
                aria-pressed={choiceKey === keyOf(match)}
                onClick={() => setChoiceKey(keyOf(match))}
              >
                {match.label}
              </Button>
            ))}
          </div>
        )}
      </QueryBoundary>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={LINK_ID}>Link POV</Label>
        <Input
          id={LINK_ID}
          type="url"
          inputMode="url"
          placeholder="https://..."
          value={url}
          onChange={(event) => setUrl(event.target.value)}
        />
      </div>
    </MutationForm>
  );
}

/**
 * Identity of a match in the list.
 * @param match - A match choice
 * @returns A key unique within the list
 */
function keyOf(match: { sessionId: string; matchIndex: number }): string {
  return `${match.sessionId}:${match.matchIndex}`;
}

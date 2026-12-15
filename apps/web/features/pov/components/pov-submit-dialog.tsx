"use client";

import { useState } from "react";
import { Send } from "lucide-react";

import { MutationDialogShell } from "@/components/shared/mutation-dialog";
import { MutationForm } from "@/components/shared/mutation-form";
import { toastError } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSubmitPov } from "../hooks/use-pov";
import { POV_NOT_POSTED_TEXT } from "../lib/pov-text";

const LINK_ID = "pov-link";

interface PovSubmitDialogProps {
  /** Whether the dialog is open */
  open: boolean;
  /** Called when the dialog wants to open or close */
  onOpenChange: (open: boolean) => void;
  /** The battle day the POV is for */
  sessionId: string;
  /** How many matches the day has */
  matchCount: number;
}

/**
 * The dialog that submits the member's POV for one match of a day. The server owns the rules (match
 * started, link valid); a refusal stays in the form. A POV saved but not posted to Discord closes
 * the dialog and says so in a warning toast, since the POV itself was saved.
 * @param open - Whether the dialog is open
 * @param onOpenChange - Called when the dialog wants to open or close
 * @param sessionId - The battle day
 * @param matchCount - How many matches the day has
 * @returns The dialog
 */
export function PovSubmitDialog({ open, onOpenChange, sessionId, matchCount }: PovSubmitDialogProps) {
  return (
    // The shell mounts the body only while open, so every visit starts from an empty form.
    <MutationDialogShell open={open} onOpenChange={onOpenChange}>
      <PovSubmitForm sessionId={sessionId} matchCount={matchCount} onDone={() => onOpenChange(false)} />
    </MutationDialogShell>
  );
}

interface PovSubmitFormProps {
  sessionId: string;
  matchCount: number;
  /** Called once the POV is saved */
  onDone: () => void;
}

/**
 * The form body, split out so its state is created fresh on each open.
 * @param props - See `PovSubmitFormProps`
 * @returns The form
 */
function PovSubmitForm({ sessionId, matchCount, onDone }: PovSubmitFormProps) {
  const [matchIndex, setMatchIndex] = useState(1);
  const [url, setUrl] = useState("");
  const submit = useSubmitPov();
  const matches = Array.from({ length: matchCount }, (_unused, index) => index + 1);

  /** Send the POV; a POV saved but not posted raises the warning, the form's success toast still says it was saved. */
  async function run() {
    const outcome = await submit.mutateAsync({ sessionId, matchIndex, url: url.trim() });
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
      <div role="group" aria-label="Trận" className="grid grid-cols-2 gap-2">
        {matches.map((match) => (
          <Button
            key={match}
            type="button"
            variant={matchIndex === match ? "default" : "outline"}
            aria-pressed={matchIndex === match}
            onClick={() => setMatchIndex(match)}
          >
            Trận {match}
          </Button>
        ))}
      </div>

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

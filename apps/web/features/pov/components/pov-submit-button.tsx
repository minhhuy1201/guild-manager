"use client";

import { useState } from "react";
import { Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PovSubmitDialog } from "./pov-submit-dialog";

/**
 * The "Nộp POV" button and the dialog it opens. Submitting is not gated by the POV Capability, but
 * the Character must be in the active Guild: the caller renders it only then.
 * @returns The button with its dialog
 */
export function PovSubmitButton() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setIsOpen(true)}>
        <Send />
        Nộp POV
      </Button>
      <PovSubmitDialog open={isOpen} onOpenChange={setIsOpen} />
    </>
  );
}

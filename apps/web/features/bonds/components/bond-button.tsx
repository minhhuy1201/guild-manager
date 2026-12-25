"use client";

import { useState } from "react";
import { HeartHandshake } from "lucide-react";
import type { Character } from "@guild/shared/schemas";

import { MutationDialogShell } from "@/components/shared/mutation-dialog";
import { Button } from "@/components/ui/button";
import { BondEditor } from "./bond-editor";

interface BondButtonProps {
  /** Every member of the viewer's Guild */
  characters: Character[];
  /** The viewer's own character */
  ownCharacterId: string;
}

/**
 * The button that opens the dialog where a member declares their Bonds.
 * @param characters - Every member of the viewer's Guild
 * @param ownCharacterId - The viewer's own character
 * @returns The button with its dialog
 */
export function BondButton({ characters, ownCharacterId }: BondButtonProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setIsOpen(true)}>
        <HeartHandshake />
        Khai Nhất Tuyến Khiên
      </Button>
      <MutationDialogShell open={isOpen} onOpenChange={setIsOpen}>
        <BondEditor characters={characters} ownCharacterId={ownCharacterId} />
      </MutationDialogShell>
    </>
  );
}

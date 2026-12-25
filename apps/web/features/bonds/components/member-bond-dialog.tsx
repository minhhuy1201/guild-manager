"use client";

import { useState } from "react";
import { Save, Undo2, X } from "lucide-react";
import type { Character, OwnBond } from "@guild/shared/schemas";

import { RowActionButton } from "@/components/shared/action-buttons";
import { EmptyState } from "@/components/shared/empty-state";
import { GuildClassIcon } from "@/components/shared/guild-class-icon";
import { MemberPicker } from "@/components/shared/member-picker";
import { MutationDialogShell } from "@/components/shared/mutation-dialog";
import { MutationForm } from "@/components/shared/mutation-form";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { DialogDescription } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { combineQueries } from "@/lib/query-group";
import { cn } from "@/lib/utils";
import { useMemberBonds, useSaveMemberBonds } from "../hooks/use-bonds";

const LOAD_ERROR = "Không tải được danh sách Nhất Tuyến Khiên.";

interface MemberBondDialogProps {
  /** Whose Bonds are edited; null keeps the dialog closed */
  member: Character | null;
  /** Every member of the Guild on screen */
  characters: Character[];
  /** Called when the dialog closes */
  onClose: () => void;
}

/**
 * The dialog where a manager declares another member's Bonds.
 * @param member - Whose Bonds are edited; null keeps the dialog closed
 * @param characters - Every member of the Guild on screen
 * @param onClose - Called when the dialog closes
 * @returns The dialog
 */
export function MemberBondDialog({
  member,
  characters,
  onClose,
}: MemberBondDialogProps) {
  return (
    <MutationDialogShell open={member !== null} onOpenChange={onClose}>
      {member && (
        <MemberBondForm
          member={member}
          characters={characters}
          onDone={onClose}
        />
      )}
    </MutationDialogShell>
  );
}

interface MemberBondFormProps {
  member: Character;
  characters: Character[];
  onDone: () => void;
}

/**
 * One member's Bonds with the picks not saved yet. Closing the dialog unmounts this and drops them.
 * @param member - Whose Bonds are edited
 * @param characters - Every member of the Guild on screen
 * @param onDone - Called once saved
 * @returns The form
 */
function MemberBondForm({ member, characters, onDone }: MemberBondFormProps) {
  const memberBonds = useMemberBonds(member.id);
  const saveBonds = useSaveMemberBonds(member.id);
  const [added, setAdded] = useState<string[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);

  const bonds = memberBonds.data ?? [];
  const bondedIds = new Set(bonds.map((bond) => bond.characterId));
  const pending: OwnBond[] = characters
    .filter(({ id }) => added.includes(id) && !bondedIds.has(id))
    .map(({ id, name, guildClass }) => ({ characterId: id, name, guildClass }));
  const rows = [...bonds, ...pending];
  // Not `added` or `removed`: a refetch can make a pick moot, and a moot pick is not sent.
  const pendingIds = pending.map(({ characterId }) => characterId);
  const removedIds = removed.filter((id) => bondedIds.has(id));
  const candidates = characters.filter(
    ({ id }) => id !== member.id && !bondedIds.has(id) && !added.includes(id)
  );
  const isDirty = pendingIds.length > 0 || removedIds.length > 0;

  /**
   * Mark one member to be added.
   * @param characterId - The picked member
   */
  function handleAdd(characterId: string) {
    setAdded([...added, characterId]);
    // A Bond marked for removal can be gone by the next read, and would then be in both lists.
    setRemoved(removed.filter((id) => id !== characterId));
  }

  /**
   * Flip one row: drop a pick, undo a removal, or mark the Bond to be removed.
   * @param characterId - The member of the row
   */
  function handleToggle(characterId: string) {
    if (pendingIds.includes(characterId)) {
      setAdded(added.filter((id) => id !== characterId));
    } else if (removed.includes(characterId)) {
      setRemoved(removed.filter((id) => id !== characterId));
    } else {
      setRemoved([...removed, characterId]);
    }
  }

  return (
    <MutationForm
      title={`Nhất Tuyến Khiên của ${member.name}`}
      description={
        <DialogDescription>
          Người được chọn cũng tự được nối. Thay đổi có hiệu lực khi bấm Lưu.
        </DialogDescription>
      }
      submitLabel="Lưu"
      pendingLabel="Đang lưu..."
      submitIcon={<Save />}
      fallbackError="Không lưu được Nhất Tuyến Khiên, thử lại giúp mình."
      successMessage={
        isDirty ? `Đã lưu Nhất Tuyến Khiên của ${member.name}.` : null
      }
      run={async () => {
        if (!isDirty) return;
        await saveBonds.mutateAsync({ add: pendingIds, remove: removedIds });
      }}
      onDone={onDone}
    >
      <QueryBoundary
        state={combineQueries([memberBonds], LOAD_ERROR)}
        skeleton={<Skeleton className="h-40 rounded-inner" />}
      >
        <fieldset
          disabled={saveBonds.isPending}
          className="flex min-w-0 flex-col gap-4"
        >
          <MemberPicker
            id="member-bond"
            label="Thêm người"
            characters={candidates}
            value=""
            onChange={handleAdd}
          />
          {rows.length === 0 ? (
            <EmptyState
              message={`${member.name} chưa có Nhất Tuyến Khiên với ai.`}
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {rows.map(({ characterId, name, guildClass }) => {
                const isNew = pendingIds.includes(characterId);
                const isRemoved = removed.includes(characterId);

                return (
                  <li
                    key={characterId}
                    className={cn(
                      "flex items-center gap-3 rounded-inner border px-3 py-2",
                      isNew && "border-dashed border-jade",
                      isRemoved && "border-dashed text-muted-foreground"
                    )}
                  >
                    <GuildClassIcon guildClass={guildClass} />
                    {/* The mark sits under the name: beside it, a phone cuts the name short. */}
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn("truncate", isRemoved && "line-through")}
                      >
                        {name}
                      </p>
                      {(isNew || isRemoved) && (
                        <p className="text-sm text-muted-foreground">
                          {isNew ? "sẽ thêm" : "sẽ gỡ"}
                        </p>
                      )}
                    </div>
                    <RowActionButton
                      label={isRemoved ? `Giữ lại ${name}` : `Gỡ ${name}`}
                      icon={
                        isRemoved ? (
                          <Undo2 className="size-4" />
                        ) : (
                          <X className="size-4" />
                        )
                      }
                      onClick={() => handleToggle(characterId)}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>
      </QueryBoundary>
    </MutationForm>
  );
}

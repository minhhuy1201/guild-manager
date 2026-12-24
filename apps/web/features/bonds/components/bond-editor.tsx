"use client";

import { useState } from "react";
import type { Character, OwnBond } from "@guild/shared/schemas";

import { DeleteAction } from "@/components/shared/action-buttons";
import { EmptyState } from "@/components/shared/empty-state";
import { GuildClassIcon } from "@/components/shared/guild-class-icon";
import { MemberPicker } from "@/components/shared/member-picker";
import { useReportMutationPending } from "@/components/shared/mutation-pending";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { Spinner } from "@/components/shared/spinner";
import { toastSuccess } from "@/components/shared/toast";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useSessionRecovery } from "@/hooks/use-session-recovery";
import { errorMessageOf } from "@/lib/error-message";
import { combineQueries } from "@/lib/query-group";
import { useAddBond, useOwnBonds, useRemoveBond } from "../hooks/use-bonds";

const LOAD_ERROR = "Không tải được danh sách Nhất Tuyến Khiên.";
const ADD_ERROR = "Không khai được Nhất Tuyến Khiên, thử lại giúp mình.";
const REMOVE_ERROR = "Không gỡ được Nhất Tuyến Khiên, thử lại giúp mình.";

interface BondEditorProps {
  /** Every member of the viewer's Guild */
  characters: Character[];
  /** The viewer's own character */
  ownCharacterId: string;
}

/**
 * The body of the Bond dialog: a picker that declares a Bond as soon as someone is picked, and the
 * viewer's Bonds, each with a remove button. Every change is saved at once, so there is no submit.
 * @param characters - Every member of the viewer's Guild
 * @param ownCharacterId - The viewer's own character
 * @returns The dialog body
 */
export function BondEditor({ characters, ownCharacterId }: BondEditorProps) {
  const ownBonds = useOwnBonds();
  const addBond = useAddBond();
  const removeBond = useRemoveBond();
  const recoverSession = useSessionRecovery();
  const reportPending = useReportMutationPending();
  const [error, setError] = useState<string | null>(null);

  const bonds = ownBonds.data ?? [];
  const bondedIds = new Set(bonds.map((bond) => bond.characterId));
  const candidates = characters.filter(
    ({ id }) => id !== ownCharacterId && !bondedIds.has(id)
  );
  const isSaving = addBond.isPending || removeBond.isPending;

  /**
   * Run one write, then say how it went.
   * @param write - The write
   * @param successMessage - The toast once it is saved
   * @param fallbackError - Shown when the failure carries no message of its own
   */
  async function save(
    write: () => Promise<unknown>,
    successMessage: string,
    fallbackError: string
  ) {
    setError(null);
    reportPending(true);
    try {
      await write();
      toastSuccess(successMessage);
    } catch (caught) {
      if (recoverSession(caught)) return;
      setError(errorMessageOf(caught, fallbackError));
    } finally {
      reportPending(false);
    }
  }

  /**
   * Declare a Bond with the member just picked.
   * @param characterId - The picked member
   */
  function handleAdd(characterId: string) {
    const name = candidates.find(({ id }) => id === characterId)?.name;

    void save(
      () => addBond.mutateAsync(characterId),
      `Đã khai Nhất Tuyến Khiên với ${name}.`,
      ADD_ERROR
    );
  }

  /**
   * Remove one Bond.
   * @param bond - The Bond to remove
   */
  function handleRemove({ characterId, name }: OwnBond) {
    void save(
      () => removeBond.mutateAsync(characterId),
      `Đã gỡ Nhất Tuyến Khiên với ${name}.`,
      REMOVE_ERROR
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Khai Nhất Tuyến Khiên</DialogTitle>
        <DialogDescription>
          Chọn người có Nhất Tuyến Khiên với bạn. Người đó cũng tự được nối, và
          cả hai đều gỡ được. Mỗi thay đổi được lưu ngay.
        </DialogDescription>
      </DialogHeader>
      <QueryBoundary
        state={combineQueries([ownBonds], LOAD_ERROR)}
        skeleton={<Skeleton className="h-40 rounded-inner" />}
      >
        {/* One write at a time: the first to settle would otherwise let the dialog close. */}
        <fieldset disabled={isSaving} className="min-w-0">
          <MemberPicker
            id="bond-member"
            characters={candidates}
            value=""
            onChange={handleAdd}
          />
        </fieldset>
        {/* Keeps its height, so a message never pushes the list. */}
        <div className="flex min-h-5 items-center text-sm">
          {isSaving && <Spinner label="Đang lưu..." />}
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
        </div>
        {bonds.length === 0 ? (
          <EmptyState message="Bạn chưa khai Nhất Tuyến Khiên với ai." />
        ) : (
          <ul className="flex flex-col gap-2">
            {bonds.map((bond) => (
              <li
                key={bond.characterId}
                className="flex items-center gap-3 rounded-inner border px-3 py-2"
              >
                <GuildClassIcon guildClass={bond.guildClass} />
                <span className="min-w-0 flex-1 truncate">{bond.name}</span>
                <DeleteAction
                  label={`Gỡ ${bond.name}`}
                  disabled={isSaving}
                  onClick={() => handleRemove(bond)}
                />
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
    </>
  );
}

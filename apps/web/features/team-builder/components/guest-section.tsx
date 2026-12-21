"use client";

import { useState } from "react";
import { GUILD_CLASS_LABEL } from "@guild/shared/enums";
import type { Guest } from "@guild/shared/schemas";

import { CreateButton } from "@/components/shared/action-buttons";
import { SectionTitle } from "@/components/shared/section-title";
import { Spinner } from "@/components/shared/spinner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { errorMessageOf } from "@/lib/error-message";
import { GUILD_CLASS_IMAGE, guildClassSurface } from "@/lib/guild-class";
import { useGuests } from "../hooks/use-guests";
import { DeleteGuestDialog } from "./delete-guest-dialog";
import { GuestFormDialog } from "./guest-form-dialog";

interface GuestSectionProps {
  /** Whether the day on screen is a Guild War, which never takes a Guest */
  isGuildWar: boolean;
}

/**
 * The "Khách" part of the pool: the active Guild's Guests, one list for every scrim day. Adding,
 * editing and deleting one saves at once and never touches the formation draft. Absent on a Guild
 * War day.
 * @param isGuildWar - Whether the day on screen is a Guild War
 * @returns The Guest list with its add / edit / delete dialogs, or nothing on a Guild War
 */
export function GuestSection({ isGuildWar }: GuestSectionProps) {
  const guests = useGuests();
  // `undefined`: closed; `null`: adding; a Guest: editing that one.
  const [editing, setEditing] = useState<Guest | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<Guest | null>(null);

  if (isGuildWar) return null;

  const list = guests.data ?? [];

  return (
    <section aria-label="Khách" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <SectionTitle count={list.length}>Khách</SectionTitle>
        <CreateButton
          label="Thêm khách"
          variant="outline"
          onClick={() => setEditing(null)}
        />
      </div>

      {guests.isError ? (
        <p className="text-sm text-destructive">
          {errorMessageOf(guests.error, "Không tải được danh sách khách.")}
        </p>
      ) : guests.isPending ? (
        <Spinner label="Đang tải danh sách khách" />
      ) : list.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Chưa có khách. Thêm người ngoài bang để xếp vào đội hình scrim.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-4">
          {list.map((guest) => (
            <GuestCard
              key={guest.id}
              guest={guest}
              onClick={() => setEditing(guest)}
            />
          ))}
        </div>
      )}

      <GuestFormDialog
        open={editing !== undefined}
        guest={editing ?? null}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined);
        }}
        onDelete={(guest) => {
          setEditing(undefined);
          setDeleting(guest);
        }}
      />

      <DeleteGuestDialog guest={deleting} onClose={() => setDeleting(null)} />
    </section>
  );
}

interface GuestCardProps {
  /** Guest to show */
  guest: Guest;
  /** Opens the edit dialog */
  onClick: () => void;
}

/**
 * One Guest as a button on its class colour, like a member card; pressing it opens the edit dialog.
 * @param guest - Guest to show
 * @param onClick - Opens the edit dialog
 * @returns The Guest button
 */
function GuestCard({ guest, onClick }: GuestCardProps) {
  const classLabel = GUILD_CLASS_LABEL[guest.guildClass];

  return (
    <button
      type="button"
      aria-label={`Sửa khách ${guest.name}`}
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left shadow-sm"
      style={guildClassSurface(guest.guildClass)}
    >
      <Avatar size="sm" className="shrink-0">
        <AvatarImage src={GUILD_CLASS_IMAGE[guest.guildClass]} alt={classLabel} />
        <AvatarFallback>{classLabel[0]}</AvatarFallback>
      </Avatar>
      <span className="line-clamp-2 min-w-0 flex-1 text-sm font-medium break-words">
        {guest.name}
      </span>
    </button>
  );
}

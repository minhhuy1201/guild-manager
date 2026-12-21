"use client";

import { useState } from "react";
import Image from "next/image";
import { Save, Swords, Trash2, UserRound } from "lucide-react";
import {
  GUILD_CLASS_LABEL,
  GUILD_CLASS_OPTIONS,
  type GuildClass,
} from "@guild/shared/enums";
import { GUEST_NAME_MAX_LENGTH, type Guest } from "@guild/shared/schemas";

import { FieldLabel } from "@/components/shared/field-label";
import { MutationDialogShell } from "@/components/shared/mutation-dialog";
import { MutationForm } from "@/components/shared/mutation-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GUILD_CLASS_IMAGE } from "@/lib/guild-class";
import { useCreateGuest, useUpdateGuest } from "../hooks/use-guest-mutations";

interface GuestFormDialogProps {
  /** Whether the dialog is open */
  open: boolean;
  /** Guest being edited; null means adding one */
  guest: Guest | null;
  /** Called when the dialog wants to open or close */
  onOpenChange: (open: boolean) => void;
  /** Called with the Guest when "Xoá khách" is pressed; the caller asks for confirmation */
  onDelete: (guest: Guest) => void;
}

/**
 * The add/edit Guest form: a name and a class, saved at once - apart from the formation draft.
 * @param open - Whether the dialog is open
 * @param guest - Guest being edited; null means adding one
 * @param onOpenChange - Called when the dialog wants to open or close
 * @param onDelete - Called with the Guest when "Xoá khách" is pressed
 * @returns The form dialog
 */
export function GuestFormDialog({
  open,
  guest,
  onOpenChange,
  onDelete,
}: GuestFormDialogProps) {
  return (
    // The shell only mounts the body while open, so the form state resets on every open.
    <MutationDialogShell open={open} onOpenChange={onOpenChange}>
      <GuestForm
        guest={guest}
        onDone={() => onOpenChange(false)}
        onDelete={onDelete}
      />
    </MutationDialogShell>
  );
}

interface GuestFormProps {
  /** Guest being edited; null means adding one */
  guest: Guest | null;
  /** Called once the write resolved */
  onDone: () => void;
  /** Called with the Guest when "Xoá khách" is pressed */
  onDelete: (guest: Guest) => void;
}

/**
 * A Guest's two fields.
 * @param guest - Guest being edited; null means adding one
 * @param onDone - Called once the write resolved
 * @param onDelete - Called with the Guest when "Xoá khách" is pressed
 * @returns The add/edit Guest form
 */
function GuestForm({ guest, onDone, onDelete }: GuestFormProps) {
  const [name, setName] = useState(guest?.name ?? "");
  const [guildClass, setGuildClass] = useState<GuildClass>(
    guest?.guildClass ?? GUILD_CLASS_OPTIONS[0]
  );
  const createMutation = useCreateGuest();
  const updateMutation = useUpdateGuest();

  return (
    <MutationForm
      title={guest ? "Sửa khách" : "Thêm khách"}
      submitLabel="Lưu"
      pendingLabel="Đang lưu..."
      submitIcon={<Save />}
      fallbackError="Không lưu được khách."
      successMessage={
        guest ? `Đã lưu thay đổi cho ${name.trim()}.` : `Đã thêm ${name.trim()}.`
      }
      onDone={onDone}
      run={async () => {
        const input = { name: name.trim(), guildClass };

        if (guest) {
          await updateMutation.mutateAsync({ id: guest.id, input });
          return;
        }
        await createMutation.mutateAsync(input);
      }}
    >
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="guest-name" icon={<UserRound />}>
          Tên
        </FieldLabel>
        <Input
          id="guest-name"
          required
          maxLength={GUEST_NAME_MAX_LENGTH}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="guest-class" icon={<Swords />}>
          Lưu phái
        </FieldLabel>
        <Select
          value={guildClass}
          onValueChange={(next) => setGuildClass(String(next) as GuildClass)}
        >
          <SelectTrigger id="guest-class" className="w-full">
            <SelectValue>
              {() => <GuildClassOption guildClass={guildClass} />}
            </SelectValue>
          </SelectTrigger>
          {/* Open as a popover under the trigger instead of anchoring the selected item to it. */}
          <SelectContent alignItemWithTrigger={false}>
            {GUILD_CLASS_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                <GuildClassOption guildClass={option} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {guest && (
        <Button
          type="button"
          variant="ghost"
          className="justify-self-start text-destructive"
          onClick={() => onDelete(guest)}
        >
          <Trash2 />
          Xoá khách
        </Button>
      )}
    </MutationForm>
  );
}

interface GuildClassOptionProps {
  /** Class to display */
  guildClass: GuildClass;
}

/**
 * One class row in the select: icon then name, as in the member form.
 * @param guildClass - Class to display
 * @returns The icon with the class name
 */
function GuildClassOption({ guildClass }: GuildClassOptionProps) {
  return (
    <span className="flex items-center gap-2">
      <Image
        src={GUILD_CLASS_IMAGE[guildClass]}
        alt=""
        width={20}
        height={20}
        className="size-5 rounded-sm object-cover"
      />
      {GUILD_CLASS_LABEL[guildClass]}
    </span>
  );
}

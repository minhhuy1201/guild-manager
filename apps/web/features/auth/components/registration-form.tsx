"use client";

import { useState, type FormEvent } from "react";
import { Check, Swords, UserRound } from "lucide-react";

import {
  GUILD_CLASS_LABEL,
  GUILD_CLASS_OPTIONS,
  type GuildClass,
} from "@guild/shared/enums";
import { safeRedirect } from "@guild/shared/lib";

import { ErrorNotice } from "@/components/shared/error-notice";
import { FieldLabel } from "@/components/shared/field-label";
import { Spinner } from "@/components/shared/spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { completeRegistration } from "../api/registration-action";

/** The longest in-game name the API accepts, mirrored here so the box stops at the same place. */
const NAME_MAX_LENGTH = 50;

/**
 * Say what still keeps "Hoàn tất" locked.
 * @param hasName - The name box holds more than spaces
 * @param hasClass - A class is picked
 * @returns The sentence, null when nothing is missing
 */
function missingHint(hasName: boolean, hasClass: boolean): string | null {
  if (!hasName && !hasClass)
    return "Nhập tên ingame và chọn lưu phái để hoàn tất.";
  if (!hasName) return "Nhập tên ingame để hoàn tất.";
  if (!hasClass) return "Chọn lưu phái để hoàn tất.";

  return null;
}

interface RegistrationFormProps {
  /** The pending-registration token from the page's URL */
  token: string;
  /** Path the player was heading to when they signed in */
  redirect: string | undefined;
  /** The server nickname, else the Discord name */
  suggestedName: string;
  /** Set when the player holds exactly one class role */
  suggestedClass: GuildClass | null;
}

/**
 * The "Hoàn tất hồ sơ" form: confirm the in-game name and class, then land signed in.
 * @param token - The pending-registration token
 * @param redirect - Path to go to once the member exists
 * @param suggestedName - Prefill of the name box
 * @param suggestedClass - Prefill of the class picker, null to make the player choose
 * @returns The form
 */
export function RegistrationForm({
  token,
  redirect,
  suggestedName,
  suggestedClass,
}: RegistrationFormProps) {
  const [name, setName] = useState(suggestedName);
  const [guildClass, setGuildClass] = useState<GuildClass | null>(
    suggestedClass
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const hasName = name.trim() !== "";
  const canSubmit = hasName && guildClass !== null && !isPending;
  const hint = isPending ? null : missingHint(hasName, guildClass !== null);

  /**
   * Create the member and sign in; on failure keep the form with the API's sentence.
   * @param event - Submit event of the form
   * @returns Promise settled once the page is leaving or the error is on screen
   */
  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;

    setError(null);
    setIsPending(true);
    const result = await completeRegistration({
      token,
      name: name.trim(),
      guildClass,
    });

    if (!result.ok) {
      setError(result.message);
      setIsPending(false);

      return;
    }

    // A full load, not a client navigation: the session cookies just changed, and every cached read
    // belongs to nobody. The pending flag stays on so the button cannot be pressed twice.
    window.location.assign(safeRedirect(redirect));
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-full flex-col gap-4 text-left"
    >
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="registration-name" icon={<UserRound />}>
          Tên ingame
        </FieldLabel>
        <Input
          id="registration-name"
          required
          maxLength={NAME_MAX_LENGTH}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          Tên nhân vật bạn chơi trong game. Bang sẽ thấy tên này, không phải
          tên Discord.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="registration-class" icon={<Swords />}>
          Lưu phái
        </FieldLabel>
        <Select
          value={guildClass}
          onValueChange={(next) => setGuildClass(next as GuildClass)}
        >
          <SelectTrigger id="registration-class" className="w-full">
            <SelectValue placeholder="Chọn lưu phái">
              {(value: GuildClass | null) =>
                value ? GUILD_CLASS_LABEL[value] : "Chọn lưu phái"
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            {GUILD_CLASS_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {GUILD_CLASS_LABEL[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error && <ErrorNotice message={error} />}

      <div className="flex flex-col gap-1.5">
        {/* Two lines are kept even when empty: the sentence wraps on a phone, and the button must not move. */}
        <p
          id="registration-hint"
          className="flex min-h-10 items-end justify-center text-center text-sm text-muted-foreground"
        >
          {hint}
        </p>
        <Button
          type="submit"
          size="lg"
          disabled={!canSubmit}
          aria-describedby={hint ? "registration-hint" : undefined}
        >
          {isPending ? <Spinner /> : <Check />}
          {isPending ? "Đang tạo hồ sơ..." : "Hoàn tất"}
        </Button>
      </div>
    </form>
  );
}

"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { PrizeTier } from "@guild/shared/enums";
import {
  CAT_RACE_PRIZE_NAME_MAX,
  CAT_RACE_PRIZE_QUANTITY_MAX,
  type CatRacePrize,
} from "@guild/shared/schemas";

import { FieldLabel } from "@/components/shared/field-label";
import { MutationDialogShell } from "@/components/shared/mutation-dialog";
import { MutationForm } from "@/components/shared/mutation-form";
import { QuantityField } from "@/components/shared/quantity-field";
import { Input } from "@/components/ui/input";
import {
  useAddCatRacePrize,
  useUpdateCatRacePrize,
} from "../hooks/use-cat-race-mutations";
import {
  PRIZE_TIER_FIELD_LABEL,
  PRIZE_TIER_HINT,
  PRIZE_TIER_OPTIONS,
} from "../lib/prize-tier-style";
import { ChoiceButtons } from "./choice-buttons";

interface PrizeFormDialogProps {
  eventId: string;
  open: boolean;
  /** Prize being edited; null adds a new one */
  prize: CatRacePrize | null;
  onOpenChange: (open: boolean) => void;
}

/**
 * Add or edit a prize: name, quantity, tier.
 * @param eventId - Event the prize belongs to
 * @param open - Whether the dialog is open
 * @param prize - Prize being edited; null adds
 * @param onOpenChange - Called when the dialog wants to open or close
 * @returns The dialog
 */
export function PrizeFormDialog({
  eventId,
  open,
  prize,
  onOpenChange,
}: PrizeFormDialogProps) {
  return (
    <MutationDialogShell open={open} onOpenChange={onOpenChange}>
      <PrizeFormBody eventId={eventId} prize={prize} onDone={() => onOpenChange(false)} />
    </MutationDialogShell>
  );
}

interface PrizeFormBodyProps {
  eventId: string;
  prize: CatRacePrize | null;
  onDone: () => void;
}

/**
 * Fields and write of the prize form.
 * @param eventId - Event the prize belongs to
 * @param prize - Prize being edited; null adds
 * @param onDone - Called once the write resolved
 * @returns The form
 */
function PrizeFormBody({ eventId, prize, onDone }: PrizeFormBodyProps) {
  const addPrize = useAddCatRacePrize();
  const updatePrize = useUpdateCatRacePrize();
  const [name, setName] = useState(prize?.name ?? "");
  const [quantity, setQuantity] = useState(prize?.quantity ?? 1);
  const [tier, setTier] = useState<PrizeTier>(prize?.tier ?? PrizeTier.MEDIUM);

  return (
    <MutationForm
      title={prize ? "Sửa hạng mục" : "Thêm hạng mục"}
      description={
        prize
          ? `Đã trao ${prize.awardedCount}; số lượng không được thấp hơn số đã trao.`
          : undefined
      }
      submitLabel="Lưu"
      pendingLabel="Đang lưu..."
      submitIcon={<Save />}
      fallbackError="Không lưu được hạng mục."
      successMessage={
        prize ? `Đã lưu hạng mục ${name.trim()}.` : `Đã thêm hạng mục ${name.trim()}.`
      }
      onCancel={onDone}
      onDone={onDone}
      run={async () => {
        const fields = { name, quantity, tier };
        if (prize) {
          await updatePrize.mutateAsync({ id: eventId, prizeId: prize.id, ...fields });
          return;
        }
        await addPrize.mutateAsync({ id: eventId, ...fields });
      }}
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor="cat-race-prize-name" icon={<Save />}>
          Tên hạng mục
        </FieldLabel>
        <Input
          id="cat-race-prize-name"
          value={name}
          maxLength={CAT_RACE_PRIZE_NAME_MAX}
          onChange={(event) => setName(event.target.value)}
          required
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="cat-race-prize-quantity" icon={<Save />}>
          Số lượng
        </FieldLabel>
        <QuantityField
          id="cat-race-prize-quantity"
          label="Số lượng"
          max={CAT_RACE_PRIZE_QUANTITY_MAX}
          value={quantity}
          onValueChange={setQuantity}
        />
      </div>
      <div className="grid gap-2">
        <span className="text-sm font-medium">{PRIZE_TIER_FIELD_LABEL}</span>
        <ChoiceButtons
          label={PRIZE_TIER_FIELD_LABEL}
          value={tier}
          options={PRIZE_TIER_OPTIONS}
          onChange={setTier}
        />
        <p className="text-sm text-muted-foreground">{PRIZE_TIER_HINT}</p>
      </div>
    </MutationForm>
  );
}

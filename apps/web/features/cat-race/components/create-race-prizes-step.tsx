"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Plus, Trash2, Type, X } from "lucide-react";
import {
  CAT_RACE_NAME_MAX,
  CAT_RACE_PRIZE_NAME_MAX,
  CAT_RACE_PRIZE_QUANTITY_MAX,
  type CatRacePrizeTemplate,
} from "@guild/shared/schemas";

import { FieldLabel } from "@/components/shared/field-label";
import { QuantityField } from "@/components/shared/quantity-field";
import { Button } from "@/components/ui/button";
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PRIZE_TIER_HINT } from "../lib/prize-tier-style";
import { CreateRaceStepIndicator } from "./create-race-step-indicator";
import { PrizeTierSelect } from "./prize-tier-select";

/**
 * One grid for the caption row and every prize row, so each caption sits over its column. Below `sm`
 * four columns leave the name no room (360px floor, root font 115%), so the quantity takes a whole
 * second line and the captions go: the quantity carries its own "Số lượng" there.
 */
const PRIZE_ROW_GRID =
  "grid items-center gap-2 max-sm:grid-cols-[5rem_minmax(0,1fr)_2.5rem] sm:grid-cols-[5rem_minmax(0,1fr)_9rem_2.5rem]";

interface CreateRacePrizesStepProps {
  name: string;
  prizes: readonly CatRacePrizeTemplate[];
  onNameChange: (name: string) => void;
  onEditPrize: (index: number, patch: Partial<CatRacePrizeTemplate>) => void;
  onAddPrize: () => void;
  onRemovePrize: (index: number) => void;
  onCancel: () => void;
  onNext: () => void;
}

/**
 * Step 1 of the create form: the event's name and its prizes. Its own `<form>`, so the browser
 * blocks "Tiếp" on an empty prize name or a quantity out of range.
 * @param name - Event name
 * @param prizes - Prize lines
 * @param onNameChange - Receives the new name
 * @param onEditPrize - Patches one prize line
 * @param onAddPrize - Adds a blank prize line
 * @param onRemovePrize - Removes one prize line
 * @param onCancel - Closes the dialog
 * @param onNext - Goes to the roster step
 * @returns The step
 */
export function CreateRacePrizesStep({
  name,
  prizes,
  onNameChange,
  onEditPrize,
  onAddPrize,
  onRemovePrize,
  onCancel,
  onNext,
}: CreateRacePrizesStepProps) {
  // A key per row, not the index: a row's quantity box holds its own text, which must leave with it.
  const [rowKeys, setRowKeys] = useState(() => prizes.map((_, index) => index));
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onNext();
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <DialogHeader className="mb-2">
        <DialogTitle>Tạo đợt đua</DialogTitle>
      </DialogHeader>
      <CreateRaceStepIndicator current="prizes" />

      <div className="grid gap-2">
        <FieldLabel htmlFor="cat-race-name" icon={<Type />}>
          Tên đợt (không bắt buộc)
        </FieldLabel>
        <Input
          id="cat-race-name"
          value={name}
          maxLength={CAT_RACE_NAME_MAX}
          placeholder="Để trống: Đợt đua theo ngày"
          onChange={(event) => onNameChange(event.target.value)}
        />
      </div>

      <div className="grid gap-2">
        {/* Same inset as the inputs' own padding, so a caption starts where its text does. The
            quantity is centred between its buttons, so its caption is too. */}
        <div aria-hidden className={`${PRIZE_ROW_GRID} text-sm font-medium max-sm:hidden [&>span]:px-3.5`}>
          <span>Độ quý</span>
          <span>Hạng mục</span>
          <span className="text-center">SL</span>
          <span />
        </div>
        {prizes.map((prize, index) => (
          <div
            key={rowKeys[index]}
            className={`${PRIZE_ROW_GRID} max-sm:border-b max-sm:border-border max-sm:pb-3`}
          >
            <PrizeTierSelect
              label={`Độ quý của giải ${index + 1}`}
              value={prize.tier}
              onChange={(tier) => onEditPrize(index, { tier })}
            />
            <Input
              aria-label={`Tên hạng mục ${index + 1}`}
              value={prize.name}
              maxLength={CAT_RACE_PRIZE_NAME_MAX}
              onChange={(event) => onEditPrize(index, { name: event.target.value })}
              required
            />
            <div className="flex items-center gap-2 max-sm:col-span-3 max-sm:row-start-2">
              <span aria-hidden className="shrink-0 text-sm font-medium whitespace-nowrap sm:hidden">
                Số lượng
              </span>
              <QuantityField
                label={`Số lượng hạng mục ${index + 1}`}
                max={CAT_RACE_PRIZE_QUANTITY_MAX}
                className="max-sm:w-40 sm:w-full"
                value={prize.quantity}
                onValueChange={(quantity) => onEditPrize(index, { quantity })}
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="max-sm:col-start-3 max-sm:row-start-1"
              aria-label={`Xoá hạng mục ${index + 1}`}
              disabled={prizes.length === 1}
              onClick={() => {
                setRowKeys(rowKeys.filter((_, i) => i !== index));
                onRemovePrize(index);
              }}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setRowKeys([...rowKeys, Math.max(...rowKeys) + 1]);
            onAddPrize();
          }}
        >
          <Plus />
          Thêm hạng mục
        </Button>
        <p className="text-sm text-muted-foreground">{PRIZE_TIER_HINT}</p>
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          <X />
          Huỷ
        </Button>
        <Button type="submit">
          Tiếp
          <ArrowRight />
        </Button>
      </DialogFooter>
    </form>
  );
}

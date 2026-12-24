import { GUILD_CLASS_LABEL } from "@guild/shared/enums";
import { TriangleAlert } from "lucide-react";
import { useEffect } from "react";

import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { GUILD_CLASS_IMAGE, guildClassSurface } from "@/lib/guild-class";
import { cn } from "@/lib/utils";
import type { PoolCandidate } from "../lib/pool";
import { useBondViewStore } from "../store/bond-view-store";
import { BondDisc } from "./bond-disc";
import { useBondMarks } from "./bond-marks-context";

interface MemberCardProps {
  /** Member or Guest to display */
  character: PoolCandidate;
  /** Why this placement needs attention, e.g. the member dropped out */
  warning?: string;
  /** Short note shown under the name, e.g. "đang đánh trận 1" */
  note?: string;
  /** Extra classes for the outer element */
  className?: string;
}

/**
 * A guild member shown as a compact card: class avatar plus character name, on that class's colour.
 * Purely presentational — no drag behaviour, so it can also render inside DragOverlay.
 * A warning (the member dropped out of this battle) is a line of text on the card itself, under the
 * name, in place of the note: a phone has no hover to open a tooltip, so a red border alone told a
 * thumb nothing. The name wraps to two lines rather than being cut to one, and the tooltip still
 * carries it whole for a mouse.
 * Where the screen provides Bond marks, a bonded member wears a disc on the avatar, the card lights
 * up while a partner stands in the same team, and the tooltip says where each partner is. A warning
 * outranks the light, which would otherwise ring the warning border. While a partner's card is
 * hovered or dragged, this one is ringed.
 * @param character - Character to display
 * @param warning - Why this placement needs attention, if any
 * @param note - Short note shown under the name, if any
 * @param className - Extra classes for the outer element
 * @returns The member card wrapped in its name tooltip
 */
export function MemberCard({
  character,
  warning,
  note,
  className,
}: MemberCardProps) {
  const classLabel = GUILD_CLASS_LABEL[character.guildClass];
  const { borderColor, backgroundColor } = guildClassSurface(
    character.guildClass
  );
  const marks = useBondMarks();
  const setHoveredId = useBondViewStore((state) => state.setHoveredId);
  const partners = marks?.index.partnersOf(character.id) ?? [];
  const isBonded = partners.length > 0;
  const isBondActive =
    (marks?.index.activePartnersOf(character.id).length ?? 0) > 0;
  const isLit = isBondActive && !warning;
  // A selector with a boolean answer, so a hover redraws only the cards it lifts or drops.
  const isPartnerOfFocus = useBondViewStore((state) => {
    const focusId = marks?.draggingId ?? state.hoveredId;
    return focusId !== null && partners.includes(focusId);
  });

  // A card can leave from under a resting pointer (drop, undo, match switch) without ever being
  // left, which would keep its lines up.
  useEffect(
    () => () => {
      const { hoveredId, setHoveredId } = useBondViewStore.getState();
      if (hoveredId === character.id) setHoveredId(null);
    },
    [character.id]
  );

  const avatar = (
    <Avatar size="sm" className="shrink-0">
      <AvatarImage
        src={GUILD_CLASS_IMAGE[character.guildClass]}
        alt={classLabel}
      />
      <AvatarFallback>{classLabel[0]}</AvatarFallback>
    </Avatar>
  );

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div
            data-bond-card={marks ? character.id : undefined}
            data-bond-active={isLit ? "" : undefined}
            data-bond-partner={isPartnerOfFocus ? "" : undefined}
            onPointerEnter={
              marks ? () => setHoveredId(character.id) : undefined
            }
            onPointerLeave={marks ? () => setHoveredId(null) : undefined}
            className={cn(
              "flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left shadow-sm",
              isPartnerOfFocus && "ring-2 ring-foreground/60",
              warning && "border-destructive",
              isLit &&
                "shadow-[inset_3px_0_0_var(--jade),0_0_0_1px_color-mix(in_oklab,var(--jade)_55%,transparent),0_0_14px_-1px_color-mix(in_oklab,var(--jade)_60%,transparent)]",
              className
            )}
            // The surface always carries the class, the border only when nothing is wrong with the
            // placement: a warning owns the border, and an inline colour would outrank its class.
            style={
              warning ? { backgroundColor } : { borderColor, backgroundColor }
            }
          >
            {isBonded ? (
              <span className="relative flex shrink-0">
                {avatar}
                <BondDisc isActive={isBondActive} />
              </span>
            ) : (
              avatar
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="line-clamp-2 text-sm font-medium break-words">
                {character.name}
                {character.isGuest ? (
                  <Badge variant="secondary" className="ml-1.5 align-middle">
                    Khách
                  </Badge>
                ) : null}
              </span>
              {warning ? (
                <span className="flex items-center gap-1 text-xs text-destructive">
                  <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
                  {warning}
                </span>
              ) : note ? (
                <span className="truncate text-xs text-muted-foreground">
                  {note}
                </span>
              ) : null}
            </span>
          </div>
        }
      />
      <TooltipContent>
        {marks && isBonded ? (
          <span className="flex flex-col gap-0.5 py-0.5">
            <span className="font-semibold">{character.name}</span>
            {partners.map((id) => (
              <span key={id}>{`${marks.nameOf(id)} · ${marks.placeOf(id)}`}</span>
            ))}
          </span>
        ) : (
          character.name
        )}
      </TooltipContent>
    </Tooltip>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";
import { POOL_GAP, routeThread, type ThreadEnd } from "../lib/bond-route";
import { visibleBox } from "../lib/bond-visible-box";
import { useBondViewStore } from "../store/bond-view-store";
import { useBondMarks } from "./bond-marks-context";

/**
 * The hover and drag lines: from the card in focus to everyone holding a Bond with it. Nothing is
 * mounted, and so no frame loop runs, until there is a line to draw.
 * @param isOverFocusMode - Whether the focus mode frame covers the page
 * @returns The lines over the page, or null
 */
export function BondThreads({ isOverFocusMode }: { isOverFocusMode: boolean }) {
  const marks = useBondMarks();
  const hoveredId = useBondViewStore((state) => state.hoveredId);
  const areLinesHidden = useBondViewStore((state) => state.areLinesHidden);
  if (!marks || areLinesHidden) return null;

  const draggingId = marks.draggingId;
  const sourceId = draggingId ?? hoveredId;
  if (!sourceId) return null;

  const activeIds = marks.index.activePartnersOf(sourceId);
  // At rest the gutter thread already joins a same-team pair, so a second line would say it twice.
  const targetIds = marks.index
    .partnersOf(sourceId)
    .filter((id) => draggingId !== null || !activeIds.includes(id));
  if (targetIds.length === 0) return null;

  return (
    <Lines
      sourceId={sourceId}
      targetIds={targetIds}
      activeIds={activeIds}
      isDragging={draggingId !== null}
      isOverFocusMode={isOverFocusMode}
    />
  );
}

interface LinesProps {
  /** Member the lines start from */
  sourceId: string;
  /** Members they lead to */
  targetIds: string[];
  /** Those in the source's team, drawn solid */
  activeIds: string[];
  /** Whether the source card is on the mouse */
  isDragging: boolean;
  /** Whether the focus mode frame covers the page */
  isOverFocusMode: boolean;
}

/**
 * The card of a member as it stands on the page, never the copy being dragged.
 * @param id - Occupant id
 * @returns The card, or null when it is not rendered
 */
function placedCard(id: string): Element | null {
  return (
    [...document.querySelectorAll(`[data-bond-card="${id}"]`)].find(
      (card) => !card.closest("[data-bond-drag]")
    ) ?? null
  );
}

/** The team cards on the page, read off the slot lists inside them. */
function teamBoxes() {
  return [...document.querySelectorAll("[data-bond-team]")].map((slots) => ({
    card: slots.parentElement!.getBoundingClientRect(),
    channel: slots.getBoundingClientRect().top - POOL_GAP,
  }));
}

/**
 * The end of a line at a card standing on the page.
 * @param card - Card element
 * @param box - Its box
 * @returns The end
 */
function placedEnd(card: Element, box: DOMRect): ThreadEnd {
  const slots = card.closest("[data-bond-team]");
  return {
    box,
    teamLeft: slots?.parentElement?.getBoundingClientRect().left ?? null,
    channel: (slots?.getBoundingClientRect().top ?? box.top) - POOL_GAP,
  };
}

/**
 * The end of a line at the card on the mouse, which borrows the gap of the column it hovers over.
 * @param box - Box of the dragged card
 * @returns The end
 */
function draggedEnd(box: DOMRect): ThreadEnd {
  const middle = box.left + box.width / 2;
  const under = teamBoxes().find(
    ({ card }) => middle >= card.left && middle <= card.right
  );
  return {
    box,
    teamLeft: under?.card.left ?? null,
    channel: under?.channel ?? box.top - POOL_GAP,
  };
}

/** Where the lines start this frame, or null when the source cannot be seen. */
function sourceEnd(sourceId: string, isDragging: boolean): ThreadEnd | null {
  if (isDragging) {
    const card = document.querySelector("[data-bond-drag] [data-bond-card]");
    return card ? draggedEnd(card.getBoundingClientRect()) : null;
  }

  const card = placedCard(sourceId);
  const box = card ? visibleBox(card) : null;
  return card && box ? placedEnd(card, box) : null;
}

/**
 * Lines redrawn every frame, so they follow a drag and a scroll, and deaf to the mouse. On the page
 * they stay under the sticky header and save bar, so a scrolled line never runs across either; over
 * the focus mode (`z-40`) they have to sit above its frame, still under dialogs and popovers (`z-50`).
 */
function Lines({
  sourceId,
  targetIds,
  activeIds,
  isDragging,
  isOverFocusMode,
}: LinesProps) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const svg = svgRef.current;
      if (!svg) return;

      const from = sourceEnd(sourceId, isDragging);
      const gridRight = Math.max(0, ...teamBoxes().map(({ card }) => card.right));

      for (const line of svg.querySelectorAll<SVGGElement>("[data-bond-to]")) {
        const card = placedCard(line.dataset.bondTo!);
        const box = card ? visibleBox(card) : null;
        line.style.display = from && box ? "" : "none";
        if (!from || !card || !box) continue;

        const route = routeThread(from, placedEnd(card, box), gridRight);
        for (const path of line.querySelectorAll("path")) {
          path.setAttribute("d", route.d);
        }
        line.querySelectorAll("circle").forEach((dot, index) => {
          const [x, y] = index === 0 ? route.start : route.end;
          dot.setAttribute("cx", String(x));
          dot.setAttribute("cy", String(y));
        });
      }
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [sourceId, isDragging]);

  return createPortal(
    <svg
      ref={svgRef}
      aria-hidden
      className={cn(
        "pointer-events-none fixed inset-0 size-full text-jade",
        isOverFocusMode ? "z-[45]" : "z-10"
      )}
    >
      {targetIds.map((id) => (
        <g key={id} data-bond-to={id} style={{ display: "none" }}>
          {/* A card-coloured casing, so the line stays readable over borders and both themes. */}
          <path
            fill="none"
            className="stroke-card"
            strokeWidth={5}
            strokeLinecap="round"
            opacity={0.75}
          />
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray={activeIds.includes(id) ? undefined : "6 5"}
          />
          <circle r={4} fill="currentColor" className="stroke-card" strokeWidth={1.5} />
          <circle r={4} fill="currentColor" className="stroke-card" strokeWidth={1.5} />
        </g>
      ))}
    </svg>,
    document.body
  );
}

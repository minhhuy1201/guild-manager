// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TeamColor } from "@guild/shared/enums";

/** Colours the mocked `useTeamColors` hands out; a test sets it, `afterEach` clears it. */
let mockTeamColors: Record<string, TeamColor> = {};
vi.mock("@/features/tactics", () => ({ useTeamColors: () => mockTeamColors }));

import { PovTeamChip } from "../components/pov-team-chip";

afterEach(() => {
  cleanup();
  mockTeamColors = {};
});

/**
 * The colour dot inside the rendered chip.
 * @param container - The render container
 * @returns The dot, or null when the chip has none
 */
function dotOf(container: HTMLElement): Element | null {
  return container.querySelector("[data-slot='team-dot']");
}

describe("PovTeamChip", () => {
  it("paints the dot in the colour a manager chose for the team", () => {
    mockTeamColors = { "3": TeamColor.RED };

    const { container } = render(<PovTeamChip teamNumber={3} teamName="Hổ" />);

    expect(screen.getByText("Hổ")).toBeTruthy();
    expect(dotOf(container)?.className).toContain("bg-red");
  });

  it("falls back to the team's default colour when none was chosen or colours are still loading", () => {
    const { container } = render(<PovTeamChip teamNumber={9} teamName="Đội 9" />);

    expect(screen.getByText("Đội 9")).toBeTruthy();
    expect(dotOf(container)?.className).toContain("bg-gold");
  });

  it("shows a neutral Ngoài đội hình chip with no dot for a POV outside the line-up", () => {
    const { container } = render(<PovTeamChip teamNumber={null} teamName={null} />);

    expect(screen.getByText("Ngoài đội hình")).toBeTruthy();
    expect(dotOf(container)).toBeNull();
  });
});

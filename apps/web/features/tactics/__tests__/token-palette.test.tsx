// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TACTIC_INSIGNIA } from "@guild/shared/lib";
import type { TacticInsigniaEntry, TacticTokenPreset } from "@guild/shared/schemas";

let presets: TacticTokenPreset[] = [];
let insignia: TacticInsigniaEntry[] | undefined;

vi.mock("../hooks/use-tactic-insignia", () => ({
  useTacticInsignia: () => ({ data: insignia, isPending: insignia === undefined }),
}));

vi.mock("../hooks/use-token-presets", () => ({
  useTokenPresets: () => ({ data: presets, isPending: false }),
}));

import { TokenPalette } from "../components/token-palette";
import { TOKEN_DRAG_TYPE } from "../lib/built-in-tokens";

afterEach(cleanup);

const handlers = {
  onToggle: vi.fn(),
  onSelect: vi.fn(),
  onManagePresets: vi.fn(),
  onDragStart: vi.fn(),
  onDragEnd: vi.fn(),
};

beforeEach(() => {
  insignia = undefined;
  presets = [
    { id: "p1", label: "Đội cảm tử", icon: "skull", sortOrder: 1 },
  ];
});

/**
 * Render the palette of an admin with nothing picked yet.
 * @param props - Fields to change from the default
 * @returns Nothing
 */
function renderPalette(
  props: Partial<React.ComponentProps<typeof TokenPalette>> = {}
) {
  render(
    <TokenPalette
      collapsed={false}
      canEdit
      selected={null}
      {...handlers}
      {...props}
    />
  );
}

describe("TokenPalette", () => {
  it("shows the default Insignia names while the names are loading", () => {
    renderPalette();

    const group = screen.getByRole("heading", { name: "Quân hiệu" })
      .parentElement as HTMLElement;

    expect(within(group).getByText("Trinh sát")).toBeTruthy();
    expect(within(group).getAllByRole("button")).toHaveLength(7);
  });

  it("shows the guild's own Insignia name on the button, the tooltip text and for screen readers", () => {
    insignia = TACTIC_INSIGNIA.map(({ key, icon, defaultLabel }) => ({
      key,
      icon,
      defaultLabel,
      label: key === "scout" ? "Do thám" : defaultLabel,
    }));
    renderPalette();

    const group = screen.getByRole("heading", { name: "Quân hiệu" })
      .parentElement as HTMLElement;

    expect(within(group).getByText("Do thám").className).toContain("sr-only");
    expect(within(group).queryByText("Trinh sát")).toBeNull();
    expect(within(group).getByRole("button", { name: "Do thám" })).toBeTruthy();
  });

  it("shows the three groups in order", () => {
    renderPalette();

    expect(
      screen.getAllByRole("heading").map((heading) => heading.textContent)
    ).toEqual(["Quân hiệu", "Đội", "Tuỳ chỉnh"]);
  });

  it("gives each group its own panel, so the three read apart", () => {
    renderPalette();

    const panels = screen
      .getAllByRole("heading")
      .map((heading) => heading.parentElement as HTMLElement);

    for (const panel of panels) {
      expect(panel.className).toContain("border");
    }
    // One hue per group: the tints must not repeat down the column.
    const tints = panels.map((panel) =>
      panel.className.split(" ").filter((name) => name.startsWith("bg-")).join()
    );
    expect(new Set(tints).size).toBe(panels.length);
  });

  it("files a named role under Quân hiệu and a numbered team under Đội", () => {
    renderPalette();

    const insignia = screen.getByRole("heading", { name: "Quân hiệu" })
      .parentElement as HTMLElement;
    const teams = screen.getByRole("heading", { name: "Đội" })
      .parentElement as HTMLElement;

    expect(insignia.textContent).toContain("Đội công");
    expect(insignia.textContent).not.toContain("Đội 1");
    expect(teams.textContent).toContain("Đội 10");
  });

  it("files a saved preset under Tuỳ chỉnh", () => {
    renderPalette();

    const custom = screen.getByRole("heading", { name: "Tuỳ chỉnh" })
      .parentElement as HTMLElement;

    expect(custom.textContent).toContain("Đội cảm tử");
  });

  it("keeps the Tuỳ chỉnh heading while nothing is saved", () => {
    presets = [];
    renderPalette();

    expect(screen.getByRole("heading", { name: "Tuỳ chỉnh" })).toBeTruthy();
    expect(screen.getByText("Chưa có quân cờ tự đặt.")).toBeTruthy();
  });

  it("reports the entry the user picked", () => {
    renderPalette();
    fireEvent.click(screen.getByRole("button", { name: "Đội thủ" }));

    expect(handlers.onSelect).toHaveBeenCalledWith({
      label: "Đội thủ",
      icon: "shield",
      insigniaKey: "defense",
    });
  });

  it("lets every entry be dragged out towards the map, saying which one it is", () => {
    renderPalette();
    const entry = screen.getByRole("button", { name: "Đội cảm tử" });
    const setData = vi.fn();
    const setDragImage = vi.fn();
    const dataTransfer = { setData, setDragImage, effectAllowed: "all" };

    expect(entry.getAttribute("draggable")).toBe("true");
    fireEvent.dragStart(entry, { dataTransfer });
    fireEvent.dragEnd(entry, { dataTransfer });

    expect(handlers.onDragStart).toHaveBeenCalledWith({
      label: "Đội cảm tử",
      icon: "skull",
    });
    expect(setData).toHaveBeenCalledWith(TOKEN_DRAG_TYPE, "Đội cảm tử");
    expect(dataTransfer.effectAllowed).toBe("copy");
    // The browser's own drag image is always faded; the editor draws a solid one instead.
    expect(setDragImage).toHaveBeenCalledWith(expect.any(HTMLImageElement), 0, 0);
    expect(handlers.onDragEnd).toHaveBeenCalled();
  });

  it("keeps the toggle reachable once folded, so the palette can be opened again", () => {
    renderPalette({ collapsed: true });

    // The folded column holds the toggle and nothing else: the title is what used to push it out.
    const toggle = screen.getByRole("button", { name: "Mở bảng quân cờ" });

    fireEvent.click(toggle);
    expect(handlers.onToggle).toHaveBeenCalled();
  });

  it("hides the preset manager from a member", () => {
    renderPalette({ canEdit: false });

    expect(screen.queryByRole("button", { name: /Thêm đội/ })).toBeNull();
  });
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GuildClass } from "@guild/shared/enums";
import type { PovDayDetail, PovRow } from "@guild/shared/schemas";

const { usePovDay } = vi.hoisted(() => ({ usePovDay: vi.fn() }));

vi.mock("../hooks/use-pov", () => ({ usePovDay }));
vi.mock("../components/pov-submit-dialog", () => ({
  PovSubmitDialog: ({ open, matchCount }: { open: boolean; matchCount: number }) =>
    open ? <div>dialog {matchCount}</div> : null,
}));
vi.mock("@/components/shared/page-header", () => ({
  PageHeader: ({ title, actions }: { title: string; actions?: React.ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {actions}
    </div>
  ),
}));

// The team colours read lives in the tactics feature; every team shows its default colour here.
vi.mock("@/features/tactics", () => ({ useTeamColors: () => ({}) }));
import { PovDayScreen } from "../components/pov-day-screen";

/**
 * A POV row for a test.
 * @param overrides - Fields to change
 * @returns The row
 */
function row(overrides: Partial<PovRow>): PovRow {
  return {
    id: "p1",
    sessionId: "s1",
    matchIndex: 1,
    matchLabel: "GW 13/12 · trận 1",
    submitterName: "Mèo Béo",
    guildClass: GuildClass.CUU_LINH,
    teamNumber: 3,
    teamName: "Hổ",
    submittedAt: "2026-12-13T12:00:00.000Z",
    label: "VISIBLE",
    isMine: false,
    ...overrides,
  };
}

const DETAIL: PovDayDetail = {
  day: {
    sessionId: "s1",
    label: "CN · 19:00 · Bang Chiến",
    matchCount: 3,
    dateTime: "2026-12-13T12:00:00.000Z",
    isGuildWar: true,
    opponent: null,
    povCount: 2,
  },
  matches: [
    { matchIndex: 1, povs: [row({ id: "p1" })] },
    { matchIndex: 2, povs: [row({ id: "p2", teamNumber: null, teamName: null, label: "HIDDEN" })] },
    { matchIndex: 3, povs: [] },
  ],
};

afterEach(cleanup);

const LOADED = { isPending: false, isError: false, error: null, refetch: vi.fn(), data: DETAIL };

describe("PovDayScreen", () => {
  it("titles the page with the API label and groups POVs by match, each row one link", () => {
    usePovDay.mockReturnValue(LOADED);

    render(<PovDayScreen sessionId="s1" />);

    expect(screen.getByText("CN · 19:00 · Bang Chiến")).toBeTruthy();
    expect(screen.getByText("Trận 1")).toBeTruthy();
    expect(screen.getByText("Trận 2")).toBeTruthy();
    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/pov/p1", "/pov/p2"]);
    expect(links[0].textContent).toBe("Mèo Béo");
    expect(links[0].parentElement?.textContent).toContain("Hổ");
    expect(links[1].parentElement?.textContent).toContain("Ngoài đội hình");
    expect(screen.getByText("Admin đã ẩn")).toBeTruthy();
  });

  it("marks my own POV and shows each state badge", () => {
    usePovDay.mockReturnValue({
      ...LOADED,
      data: {
        ...DETAIL,
        matches: [
          {
            matchIndex: 1,
            povs: [
              row({ id: "a", isMine: true }),
              row({ id: "b", label: "REPLACED" }),
              row({ id: "c", label: "DELETED" }),
            ],
          },
        ],
      },
    });

    render(<PovDayScreen sessionId="s1" />);

    expect(screen.getAllByText("Của tôi")).toHaveLength(1);
    expect(screen.getByText("Đã bị thay")).toBeTruthy();
    expect(screen.getByText("Đã xoá")).toBeTruthy();
  });

  it("collapses a match with no POV into one muted line", () => {
    usePovDay.mockReturnValue(LOADED);

    render(<PovDayScreen sessionId="s1" />);

    expect(screen.getByText("Trận 3 · chưa có POV")).toBeTruthy();
    expect(screen.queryByText("Trận 3")).toBeNull();
  });

  it("opens the submit dialog from the top button", () => {
    usePovDay.mockReturnValue(LOADED);

    render(<PovDayScreen sessionId="s1" />);
    expect(screen.queryByText("dialog 3")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Nộp POV" }));

    expect(screen.getByText("dialog 3")).toBeTruthy();
  });
});

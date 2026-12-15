// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PovDaySummary } from "@guild/shared/schemas";

const { usePovDays, useMyPovs } = vi.hoisted(() => ({ usePovDays: vi.fn(), useMyPovs: vi.fn() }));

vi.mock("../hooks/use-pov", () => ({ usePovDays, useMyPovs, useDeletePov: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/components/shared/page-header", () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

// The team colours read lives in the tactics feature; every team shows its default colour here.
vi.mock("@/features/tactics", () => ({ useTeamColors: () => ({}) }));

import { PovListScreen } from "../components/pov-list-screen";

const DAYS: PovDaySummary[] = [
  {
    sessionId: "s2",
    label: "CN · 19:00 · Bang Chiến",
    matchCount: 2,
    dateTime: "2026-12-13T12:00:00.000Z",
    isGuildWar: true,
    opponent: "Rồng Lửa",
    povCount: 3,
  },
  {
    sessionId: "s1",
    label: "CN · 19:00",
    matchCount: 1,
    dateTime: "2026-12-06T12:00:00.000Z",
    isGuildWar: false,
    opponent: null,
    povCount: 0,
  },
];

/**
 * A stand-in for the query result the screen reads.
 * @param overrides - Fields to change
 * @returns The result
 */
function queryResult(overrides: Record<string, unknown>) {
  return {
    isPending: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    data: undefined,
    ...overrides,
  };
}

afterEach(cleanup);

describe("PovListScreen", () => {
  it("lists the days in the order given, each linking to its page with its POV count", () => {
    usePovDays.mockReturnValue(queryResult({ data: DAYS }));

    render(<PovListScreen />);

    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/pov/tran/s2",
      "/pov/tran/s1",
    ]);
    expect(links[0].textContent).toContain("CN · 19:00 · Bang Chiến");
    expect(links[0].textContent).toContain("2 trận");
    expect(screen.getByText("3 POV")).toBeTruthy();
    expect(screen.getByText("0 POV")).toBeTruthy();
  });

  it("marks a Guild War with the swords icon and a scrim without", () => {
    usePovDays.mockReturnValue(queryResult({ data: DAYS }));

    render(<PovListScreen />);

    const [gw, scrim] = screen.getAllByRole("link");
    expect(gw.querySelector("svg.lucide-swords")).toBeTruthy();
    expect(scrim.querySelector("svg.lucide-swords")).toBeNull();
    expect(screen.getByText(/VS: Rồng Lửa/)).toBeTruthy();
  });

  it("swaps the day list for my POVs when the Của tôi tab is selected", () => {
    usePovDays.mockReturnValue(queryResult({ data: DAYS }));
    useMyPovs.mockReturnValue(queryResult({ data: [] }));

    render(<PovListScreen />);
    const all = screen.getByRole("tab", { name: "Tất cả" });
    const mine = screen.getByRole("tab", { name: "Của tôi" });
    expect(all.getAttribute("aria-selected")).toBe("true");
    expect(mine.getAttribute("aria-selected")).toBe("false");
    fireEvent.click(mine);

    expect(mine.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Bạn chưa nộp POV nào.")).toBeTruthy();
    expect(screen.queryByText("3 POV")).toBeNull();
  });

  it("says so when no day has started", () => {
    usePovDays.mockReturnValue(queryResult({ data: [] }));

    render(<PovListScreen />);

    expect(screen.getByText("Chưa có ngày đánh nào bắt đầu.")).toBeTruthy();
  });

  it("shows the failure message", () => {
    usePovDays.mockReturnValue(
      queryResult({ isError: true, error: new Error("Lỗi máy chủ") })
    );

    render(<PovListScreen />);

    expect(screen.queryByRole("link")).toBeNull();
  });
});

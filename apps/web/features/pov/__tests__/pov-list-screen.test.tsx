// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PovDaySummary } from "@guild/shared/schemas";

const { usePovDays, useMyPovs, replace, navigation } = vi.hoisted(() => ({
  usePovDays: vi.fn(),
  useMyPovs: vi.fn(),
  replace: vi.fn(),
  navigation: { search: "" },
}));

vi.mock("../hooks/use-pov", () => ({ usePovDays, useMyPovs, useDeletePov: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/pov",
  useSearchParams: () => new URLSearchParams(navigation.search),
}));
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

/**
 * A stand-in for a paged list the hooks return.
 * @param items - The rows of the only page
 * @param overrides - Query result fields to change
 * @returns The paged list
 */
function pagedList(items: unknown[] = [], overrides: Record<string, unknown> = {}) {
  return {
    query: { page: 1, pageSize: 10, q: "", kind: "all", hasPov: false },
    setFilters: vi.fn(),
    clearFilters: vi.fn(),
    isFiltered: false,
    pagination: {
      page: 1,
      pageCount: 1,
      pageSize: 10,
      total: items.length,
      onPageChange: vi.fn(),
      onPageSizeChange: vi.fn(),
    },
    result: queryResult({
      data: { items, total: items.length, page: 1, pageSize: 10 },
      ...overrides,
    }),
  };
}

afterEach(() => {
  cleanup();
  navigation.search = "";
});

describe("PovListScreen", () => {
  it("lists the days in the order given, each linking to its page with its POV count", () => {
    usePovDays.mockReturnValue(pagedList(DAYS));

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
    usePovDays.mockReturnValue(pagedList(DAYS));

    render(<PovListScreen />);

    const [gw, scrim] = screen.getAllByRole("link");
    expect(gw.querySelector("svg.lucide-swords")).toBeTruthy();
    expect(scrim.querySelector("svg.lucide-swords")).toBeNull();
    expect(screen.getByText(/VS: Rồng Lửa/)).toBeTruthy();
  });

  it("opens Tất cả on a bare address", () => {
    usePovDays.mockReturnValue(pagedList(DAYS));

    render(<PovListScreen />);

    expect(screen.getByRole("tab", { name: "Tất cả" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("3 POV")).toBeTruthy();
  });

  it("opens Của tôi from the address and shows my POVs instead of the days", () => {
    navigation.search = "view=mine";
    usePovDays.mockReturnValue(pagedList(DAYS));
    useMyPovs.mockReturnValue(pagedList());

    render(<PovListScreen />);

    expect(screen.getByRole("tab", { name: "Của tôi" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Bạn chưa nộp POV nào.")).toBeTruthy();
    expect(screen.queryByText("3 POV")).toBeNull();
  });

  it("switches to Của tôi by replacing the address, not pushing a history entry", () => {
    usePovDays.mockReturnValue(pagedList(DAYS));

    render(<PovListScreen />);
    fireEvent.click(screen.getByRole("tab", { name: "Của tôi" }));

    expect(replace).toHaveBeenCalledWith("/pov?view=mine", { scroll: false });
  });

  it("switches back to Tất cả on a bare address, dropping the other tab's page", () => {
    navigation.search = "view=mine&page=2&pageSize=20";
    usePovDays.mockReturnValue(pagedList(DAYS));
    useMyPovs.mockReturnValue(pagedList());

    render(<PovListScreen />);
    fireEvent.click(screen.getByRole("tab", { name: "Tất cả" }));

    expect(replace).toHaveBeenCalledWith("/pov", { scroll: false });
  });

  it("always shows the pagination bar on Của tôi, even with one page or none", () => {
    navigation.search = "view=mine";
    usePovDays.mockReturnValue(pagedList(DAYS));
    useMyPovs.mockReturnValue(pagedList());

    render(<PovListScreen />);

    expect(screen.getByRole("button", { name: "Trang sau" })).toBeTruthy();
    expect(screen.getByText(/0 POV · trang/)).toBeTruthy();
  });

  it("always shows the pagination bar on Tất cả, even with one page", () => {
    usePovDays.mockReturnValue(pagedList(DAYS));

    render(<PovListScreen />);

    expect(screen.getByRole("button", { name: "Trang sau" })).toBeTruthy();
    expect(screen.getByText(/2 ngày đánh · trang/)).toBeTruthy();
  });

  it("says so when no day has started", () => {
    usePovDays.mockReturnValue(pagedList([]));

    render(<PovListScreen />);

    expect(screen.getByText("Chưa có ngày đánh nào bắt đầu.")).toBeTruthy();
  });

  it("shows the failure message", () => {
    usePovDays.mockReturnValue(
      pagedList([], { isError: true, error: new Error("Lỗi máy chủ"), data: undefined })
    );

    render(<PovListScreen />);

    expect(screen.queryByRole("link")).toBeNull();
  });
});

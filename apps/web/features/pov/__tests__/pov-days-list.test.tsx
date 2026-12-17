// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PovDaySummary } from "@guild/shared/schemas";

const { fetchPovDays, replace, navigation } = vi.hoisted(() => ({
  fetchPovDays: vi.fn(),
  replace: vi.fn(),
  navigation: { search: "" },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/pov",
  useSearchParams: () => new URLSearchParams(navigation.search),
}));
// The server actions are the network edge; hooks and components above them run for real.
vi.mock("../api/pov-api", () => ({
  fetchPovDays,
  fetchMyPovs: vi.fn(),
  deletePov: vi.fn(),
  fetchPovDay: vi.fn(),
  fetchPovInsight: vi.fn(),
  openPov: vi.fn(),
  setPovHidden: vi.fn(),
  submitPov: vi.fn(),
}));

import { PovDaysList } from "../components/pov-days-list";

const DAY: PovDaySummary = {
  sessionId: "s2",
  label: "CN · 19:00 · Bang Chiến",
  matchCount: 2,
  dateTime: "2026-12-13T12:00:00.000Z",
  isGuildWar: true,
  opponent: "Rồng Lửa",
  povCount: 3,
};

/**
 * The server's answer for one page of battle days.
 * @param items - The days of the page
 * @param total - Days across every page
 * @param page - The page answered
 * @returns The action result
 */
function answer(items: PovDaySummary[], total = items.length, page = 1) {
  return { ok: true, data: { items, total, page, pageSize: 10 } };
}

/**
 * Render the list under a fresh query client.
 * @returns The Testing Library render result
 */
function renderList() {
  const client = new QueryClient();

  return render(
    <QueryClientProvider client={client}>
      <PovDaysList />
    </QueryClientProvider>
  );
}

/**
 * Pick a kind in the "Loại buổi" select.
 * @param label - Visible label of the kind
 */
async function pickKind(label: string) {
  fireEvent.mouseDown(await screen.findByRole("combobox", { name: "Loại buổi" }));
  const option = await screen.findByRole("option", { name: label });
  // Base UI commits an option on a click that follows a pointer press on it.
  fireEvent.pointerDown(option);
  fireEvent.click(option);
}

afterEach(() => {
  cleanup();
  fetchPovDays.mockReset();
  replace.mockReset();
  navigation.search = "";
});

describe("PovDaysList", () => {
  it("asks the server for the page and size in the address, ignoring a wrong value", async () => {
    navigation.search = "page=2&pageSize=999";
    fetchPovDays.mockResolvedValue(answer([DAY], 11, 2));

    renderList();

    expect(await screen.findByText(/11 ngày đánh · trang/)).toBeTruthy();
    expect(screen.getByText("3 POV")).toBeTruthy();
    expect(fetchPovDays).toHaveBeenCalledWith({
      page: 2,
      pageSize: 10,
      q: "",
      kind: "all",
      hasPov: false,
    });
  });

  it("moves to another page by replacing the address", async () => {
    fetchPovDays.mockResolvedValue(answer([DAY], 25));

    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "Trang sau" }));

    expect(replace).toHaveBeenCalledWith("/pov?page=2", { scroll: false });
  });

  it("lands on the last page that has days when the address points past it", async () => {
    navigation.search = "page=9";
    fetchPovDays.mockResolvedValue(answer([], 25, 9));

    renderList();

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pov?page=3", { scroll: false }));
  });

  it("shows no empty message while it moves off a page past the last one", async () => {
    navigation.search = "page=9";
    fetchPovDays.mockResolvedValue(answer([], 25, 9));

    renderList();

    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(screen.queryByText("Chưa có ngày đánh nào bắt đầu.")).toBeNull();
  });

  it("stops the search box at the longest search the server takes", async () => {
    fetchPovDays.mockResolvedValue(answer([DAY]));

    renderList();

    expect((await screen.findByLabelText("Đối thủ")).getAttribute("maxlength")).toBe("100");
  });

  describe("filters", () => {
    it("asks the server for the filters in the address, a wrong value at its default", async () => {
      navigation.search = "q=R%E1%BB%93ng&kind=both&hasPov=true";
      fetchPovDays.mockResolvedValue(answer([DAY]));

      renderList();

      await screen.findByText("3 POV");
      expect(fetchPovDays).toHaveBeenCalledWith({
        page: 1,
        pageSize: 10,
        q: "Rồng",
        kind: "all",
        hasPov: true,
      });
    });

    it("writes the opponent search 300ms after the last key, from the first page", async () => {
      navigation.search = "page=3";
      fetchPovDays.mockResolvedValue(answer([DAY], 45, 3));

      renderList();
      const box = await screen.findByLabelText("Đối thủ");
      fireEvent.change(box, { target: { value: "Rồ" } });
      fireEvent.change(box, { target: { value: " Rồng " } });

      expect(replace).not.toHaveBeenCalled();
      await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
      expect(replace).toHaveBeenCalledWith("/pov?q=R%E1%BB%93ng", { scroll: false });
    });

    it("writes the kind and the has-POV switch at once, from the first page", async () => {
      navigation.search = "page=2";
      fetchPovDays.mockResolvedValue(answer([DAY], 25, 2));

      renderList();
      fireEvent.click(await screen.findByRole("switch", { name: "Chỉ ngày có POV" }));
      expect(replace).toHaveBeenLastCalledWith("/pov?hasPov=true", { scroll: false });

      await pickKind("Scrim");
      expect(replace).toHaveBeenLastCalledWith("/pov?kind=scrim", { scroll: false });
    });

    it("disables Xoá bộ lọc while nothing filters, and the page or size does not count", async () => {
      navigation.search = "page=2&pageSize=20";
      fetchPovDays.mockResolvedValue(answer([DAY], 25, 2));

      renderList();

      const clear = await screen.findByRole("button", { name: "Xoá bộ lọc" });
      expect((clear as HTMLButtonElement).disabled).toBe(true);
    });

    it("clears every filter in one write, keeping the page size", async () => {
      navigation.search = "page=2&pageSize=20&q=ron&kind=gw&hasPov=true";
      fetchPovDays.mockResolvedValue(answer([DAY], 25, 2));

      renderList();
      const clear = await screen.findByRole("button", { name: "Xoá bộ lọc" });
      expect((clear as HTMLButtonElement).disabled).toBe(false);
      fireEvent.click(clear);

      expect(replace).toHaveBeenCalledTimes(1);
      expect(replace).toHaveBeenCalledWith("/pov?pageSize=20", { scroll: false });
    });

    it("says no day matches when a filter is on, and that none has started when none is", async () => {
      navigation.search = "kind=scrim";
      fetchPovDays.mockResolvedValue(answer([]));
      renderList();
      expect(await screen.findByText("Không ngày đánh nào khớp bộ lọc.")).toBeTruthy();
      cleanup();

      navigation.search = "";
      renderList();
      expect(await screen.findByText("Chưa có ngày đánh nào bắt đầu.")).toBeTruthy();
    });
  });
});

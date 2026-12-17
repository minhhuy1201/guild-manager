// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GuildClass } from "@guild/shared/enums";
import type { PovRow } from "@guild/shared/schemas";

const { fetchMyPovs, deletePov, replace, navigation } = vi.hoisted(() => ({
  fetchMyPovs: vi.fn(),
  deletePov: vi.fn(),
  replace: vi.fn(),
  navigation: { search: "view=mine" },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/pov",
  useSearchParams: () => new URLSearchParams(navigation.search),
}));
// The server actions are the network edge; hooks and components above them run for real.
vi.mock("../api/pov-api", () => ({
  fetchMyPovs,
  deletePov,
  fetchPovDays: vi.fn(),
  fetchPovDay: vi.fn(),
  fetchPovInsight: vi.fn(),
  openPov: vi.fn(),
  setPovHidden: vi.fn(),
  submitPov: vi.fn(),
}));
vi.mock("@/components/shared/page-header", () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

// The team colours read lives in the tactics feature; every team shows its default colour here.
vi.mock("@/features/tactics", () => ({ useTeamColors: () => ({}) }));
import { PovMineList } from "../components/pov-mine-list";

/**
 * One of the caller's POVs.
 * @param overrides - Fields to change
 * @returns The row
 */
function row(overrides: Partial<PovRow>): PovRow {
  return {
    id: "p1",
    sessionId: "s2",
    matchIndex: 2,
    matchLabel: "GW 13/12 · trận 2",
    submitterName: "Mèo Béo",
    guildClass: GuildClass.CUU_LINH,
    teamNumber: 3,
    teamName: "Hổ",
    submittedAt: "2026-12-13T12:00:00.000Z",
    label: "VISIBLE",
    isMine: true,
    ...overrides,
  };
}

/**
 * The server's answer for one page of my POVs.
 * @param items - The rows of the page
 * @param total - Rows across every page
 * @param page - The page answered
 * @returns The action result
 */
function answer(items: PovRow[], total = items.length, page = 1) {
  return { ok: true, data: { items, total, page, pageSize: 10 } };
}

/**
 * Render the list under a fresh query client.
 * @returns The Testing Library render result
 */
function renderList() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <PovMineList />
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
  fetchMyPovs.mockReset();
  deletePov.mockReset();
  navigation.search = "view=mine";
});

describe("PovMineList", () => {
  it("lists my POVs in the order given as POV rows, each with its match label and team chip, linking to its page", async () => {
    fetchMyPovs.mockResolvedValue(
      answer([row({ id: "p2" }), row({ id: "p1", sessionId: "s1", matchIndex: 1, matchLabel: "Scrim 06/12 · trận 1", teamNumber: null, teamName: null })])
    );

    renderList();

    const links = await screen.findAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/pov/p2", "/pov/p1"]);
    expect(links[0].closest("li")?.textContent).toContain("GW 13/12 · trận 2");
    expect(links[0].closest("li")?.textContent).toContain("Hổ");
    expect(links[1].closest("li")?.textContent).toContain("Scrim 06/12 · trận 1");
    expect(links[1].closest("li")?.textContent).toContain("Ngoài đội hình");
  });

  it("shows an Admin-hidden POV as a plain row with its badge and no link, but still lets me delete it", async () => {
    fetchMyPovs.mockResolvedValue(answer([row({ label: "HIDDEN" })]));

    renderList();

    expect(await screen.findByText("Admin đã ẩn")).toBeTruthy();
    expect(screen.getByText("Mèo Béo")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByRole("button", { name: /^Xoá POV/ })).toBeTruthy();
  });

  it("says so when I have no POV", async () => {
    fetchMyPovs.mockResolvedValue(answer([]));

    renderList();

    expect(await screen.findByText("Bạn chưa nộp POV nào.")).toBeTruthy();
  });

  it("deletes a POV only after the confirmation", async () => {
    fetchMyPovs.mockResolvedValue(answer([row({})]));
    deletePov.mockResolvedValue({ ok: true, data: undefined });

    renderList();
    fireEvent.click(await screen.findByRole("button", { name: /^Xoá POV GW/ }));

    expect(deletePov).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Xoá POV" }));

    await waitFor(() => expect(deletePov).toHaveBeenCalledWith("p1"));
  });

  it("asks the server for the page and size in the address, ignoring a wrong value", async () => {
    navigation.search = "view=mine&page=2&pageSize=999";
    fetchMyPovs.mockResolvedValue(answer([row({})], 11, 2));

    renderList();

    expect(await screen.findByText(/11 POV · trang/)).toBeTruthy();
    expect(fetchMyPovs).toHaveBeenCalledWith({ page: 2, pageSize: 10, kind: "all" });
  });

  it("moves to another page by replacing the address, keeping the tab", async () => {
    fetchMyPovs.mockResolvedValue(answer([row({})], 25));

    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "Trang sau" }));

    expect(replace).toHaveBeenCalledWith("/pov?view=mine&page=2", { scroll: false });
  });

  it("lands on the last page that has rows when the address points past it", async () => {
    navigation.search = "view=mine&page=9";
    fetchMyPovs.mockResolvedValue(answer([], 25, 9));

    renderList();

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/pov?view=mine&page=3", { scroll: false })
    );
  });

  it("moves back a page after deleting the last POV of the last page", async () => {
    navigation.search = "view=mine&page=2";
    fetchMyPovs.mockResolvedValueOnce(answer([row({})], 11, 2));
    fetchMyPovs.mockResolvedValue(answer([], 10, 2));
    deletePov.mockResolvedValue({ ok: true, data: undefined });

    renderList();
    fireEvent.click(await screen.findByRole("button", { name: /^Xoá POV GW/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Xoá POV" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pov?view=mine", { scroll: false }));
  });

  describe("filters", () => {
    it("asks the server for the kind in the address, a wrong value at its default", async () => {
      navigation.search = "view=mine&kind=gw";
      fetchMyPovs.mockResolvedValue(answer([row({})]));
      renderList();
      await screen.findByText(/1 POV · trang/);
      expect(fetchMyPovs).toHaveBeenCalledWith({ page: 1, pageSize: 10, kind: "gw" });
      cleanup();
      fetchMyPovs.mockClear();

      navigation.search = "view=mine&kind=both";
      renderList();
      await screen.findByText(/1 POV · trang/);
      expect(fetchMyPovs).toHaveBeenCalledWith({ page: 1, pageSize: 10, kind: "all" });
    });

    it("writes the kind from the first page, keeping the tab", async () => {
      navigation.search = "view=mine&page=2";
      fetchMyPovs.mockResolvedValue(answer([row({})], 25, 2));

      renderList();
      await pickKind("Bang Chiến");

      expect(replace).toHaveBeenCalledWith("/pov?view=mine&kind=gw", { scroll: false });
    });

    it("disables Xoá bộ lọc while nothing filters, and clears the kind in one write", async () => {
      fetchMyPovs.mockResolvedValue(answer([row({})]));
      renderList();
      const idle = await screen.findByRole("button", { name: "Xoá bộ lọc" });
      expect((idle as HTMLButtonElement).disabled).toBe(true);
      cleanup();

      navigation.search = "view=mine&kind=scrim";
      renderList();
      const clear = await screen.findByRole("button", { name: "Xoá bộ lọc" });
      expect((clear as HTMLButtonElement).disabled).toBe(false);
      fireEvent.click(clear);

      expect(replace).toHaveBeenCalledTimes(1);
      expect(replace).toHaveBeenCalledWith("/pov?view=mine", { scroll: false });
    });

    it("says no POV matches when a filter is on, and that I have none when none is", async () => {
      navigation.search = "view=mine&kind=scrim";
      fetchMyPovs.mockResolvedValue(answer([]));
      renderList();
      expect(await screen.findByText("Không POV nào khớp bộ lọc.")).toBeTruthy();
    });
  });
});

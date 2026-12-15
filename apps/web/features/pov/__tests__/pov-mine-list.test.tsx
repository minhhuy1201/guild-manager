// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GuildClass } from "@guild/shared/enums";
import type { PovDaySummary, PovRow } from "@guild/shared/schemas";

const { fetchMyPovs, deletePov } = vi.hoisted(() => ({
  fetchMyPovs: vi.fn(),
  deletePov: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));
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

const DAYS: PovDaySummary[] = [
  {
    sessionId: "s2",
    label: "CN · 19:00 · Bang Chiến",
    matchCount: 2,
    dateTime: "2026-12-13T12:00:00.000Z",
    isGuildWar: true,
    opponent: null,
    povCount: 2,
  },
  {
    sessionId: "s1",
    label: "CN · 19:00",
    matchCount: 1,
    dateTime: "2026-12-06T12:00:00.000Z",
    isGuildWar: false,
    opponent: null,
    povCount: 1,
  },
];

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
 * Render the list under a fresh query client.
 * @returns The Testing Library render result
 */
function renderList() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <PovMineList days={DAYS} />
    </QueryClientProvider>
  );
}

afterEach(() => {
  cleanup();
  fetchMyPovs.mockReset();
  deletePov.mockReset();
});

describe("PovMineList", () => {
  it("lists my POVs in the order given as POV rows, each with its match label and team chip, linking to its page", async () => {
    fetchMyPovs.mockResolvedValue({
      ok: true,
      data: [row({ id: "p2" }), row({ id: "p1", sessionId: "s1", matchIndex: 1, teamNumber: null, teamName: null })],
    });

    renderList();

    const links = await screen.findAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/pov/p2", "/pov/p1"]);
    expect(links[0].closest("li")?.textContent).toContain("GW 13/12 · trận 2");
    expect(links[0].closest("li")?.textContent).toContain("Hổ");
    expect(links[1].closest("li")?.textContent).toContain("Scrim 06/12 · trận 1");
    expect(links[1].closest("li")?.textContent).toContain("Ngoài đội hình");
  });

  it("shows an Admin-hidden POV as a plain row with its badge and no link, but still lets me delete it", async () => {
    fetchMyPovs.mockResolvedValue({ ok: true, data: [row({ label: "HIDDEN" })] });

    renderList();

    expect(await screen.findByText("Admin đã ẩn")).toBeTruthy();
    expect(screen.getByText("Mèo Béo")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByRole("button", { name: /^Xoá POV/ })).toBeTruthy();
  });

  it("says so when I have no POV", async () => {
    fetchMyPovs.mockResolvedValue({ ok: true, data: [] });

    renderList();

    expect(await screen.findByText("Bạn chưa nộp POV nào.")).toBeTruthy();
  });

  it("deletes a POV only after the confirmation", async () => {
    fetchMyPovs.mockResolvedValue({ ok: true, data: [row({})] });
    deletePov.mockResolvedValue({ ok: true, data: undefined });

    renderList();
    fireEvent.click(await screen.findByRole("button", { name: /^Xoá POV GW/ }));

    expect(deletePov).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Xoá POV" }));

    await waitFor(() => expect(deletePov).toHaveBeenCalledWith("p1"));
  });
});

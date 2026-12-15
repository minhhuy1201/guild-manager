// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GuildClass } from "@guild/shared/enums";
import type { PovOpenResult, PovRow } from "@guild/shared/schemas";

const { openPov, fetchPovInsight, fetchPovDay, deletePov, setPovHidden, replace, session } = vi.hoisted(() => ({
  fetchPovDay: vi.fn(),
  openPov: vi.fn(),
  fetchPovInsight: vi.fn(),
  deletePov: vi.fn(),
  setPovHidden: vi.fn(),
  replace: vi.fn(),
  session: { role: "MEMBER" as string },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

vi.mock("@/features/auth", () => ({
  useSession: () => ({ data: { role: session.role } }),
}));

// The server action is the network edge; everything above it runs for real.
vi.mock("../api/pov-api", () => ({
  openPov,
  fetchPovInsight,
  deletePov,
  setPovHidden,
  fetchMyPovs: vi.fn(),
  fetchPovDays: vi.fn(),
  fetchPovDay,
  submitPov: vi.fn(),
}));
vi.mock("@/components/shared/page-header", () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

// The team colours read lives in the tactics feature; every team shows its default colour here.
vi.mock("@/features/tactics", () => ({ useTeamColors: () => ({}) }));
import { PovScreen } from "../components/pov-screen";

const POV: PovRow = {
  id: "p1",
  sessionId: "s1",
  matchIndex: 2,
  submitterName: "Mèo Béo",
  guildClass: GuildClass.CUU_LINH,
  teamNumber: 3,
  teamName: "Hổ",
  submittedAt: "2026-12-13T12:00:00.000Z",
  label: "VISIBLE",
  isMine: false,
};

/**
 * Make the server action answer with a result.
 * @param result - What opening the POV returns
 */
function answerWith(result: PovOpenResult) {
  openPov.mockResolvedValue({ ok: true, data: result });
}

/**
 * Render the screen under Strict Mode, which runs effects twice in development.
 * @param id - POV id
 * @returns The Testing Library render result
 */
function renderScreen(id = "p1") {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const tree = (
    <StrictMode>
      <QueryClientProvider client={client}>
        <PovScreen id={id} />
      </QueryClientProvider>
    </StrictMode>
  );
  const view = render(tree);

  return { ...view, rerenderScreen: () => view.rerender(tree) };
}

beforeEach(() => {
  fetchPovDay.mockResolvedValue({
    ok: true,
    data: {
      day: {
        sessionId: "s1",
        label: "CN · 19:00 · Bang Chiến",
        matchCount: 3,
        dateTime: "2026-12-13T12:00:00.000Z",
        isGuildWar: true,
        opponent: null,
        povCount: 1,
      },
      matchCount: 3,
      matches: [],
    },
  });
});

afterEach(() => {
  cleanup();
  fetchPovDay.mockReset();
  openPov.mockReset();
  fetchPovInsight.mockReset();
  deletePov.mockReset();
  setPovHidden.mockReset();
  replace.mockReset();
  session.role = "MEMBER";
});

describe("PovScreen", () => {
  it("embeds a YouTube POV in a player", async () => {
    answerWith({
      status: "OK",
      pov: POV,
      url: "https://youtu.be/abcdefghijk",
      embedUrl: "https://www.youtube.com/embed/abcdefghijk",
    });

    const { container } = renderScreen();

    await waitFor(() => expect(container.querySelector("iframe")).not.toBeNull());
    expect(container.querySelector("iframe")?.getAttribute("src")).toBe(
      "https://www.youtube.com/embed/abcdefghijk"
    );
    expect(screen.queryByText("Mở link")).toBeNull();
    expect(screen.getByText(/^Mèo Béo - [^-]+$/)).toBeTruthy();
    expect(screen.getByText("Hổ")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "GW 13/12 · trận 2" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Về các POV của ngày này/ }).getAttribute("href")).toBe(
      "/pov/tran/s1"
    );
  });

  it("still shows the player when the day fails to load", async () => {
    fetchPovDay.mockResolvedValue({ ok: false, error: "x" });
    answerWith({
      status: "OK",
      pov: POV,
      url: "https://youtu.be/abcdefghijk",
      embedUrl: "https://www.youtube.com/embed/abcdefghijk",
    });

    const { container } = renderScreen();

    await waitFor(() => expect(container.querySelector("iframe")).not.toBeNull());
    expect(screen.getByRole("heading", { name: "POV" })).toBeTruthy();
  });

  it("gives any other link an Mở link button that opens a new tab", async () => {
    answerWith({ status: "OK", pov: POV, url: "https://drive.example/v/1", embedUrl: null });

    renderScreen();

    const link = await screen.findByRole("link", { name: "Mở link" });
    expect(link.getAttribute("href")).toBe("https://drive.example/v/1");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(screen.getByText("drive.example")).toBeTruthy();
  });

  it("opens the POV once, however often it renders", async () => {
    answerWith({ status: "OK", pov: POV, url: "https://drive.example/v/1", embedUrl: null });

    const { rerenderScreen } = renderScreen();
    await screen.findByRole("link", { name: "Mở link" });
    rerenderScreen();
    rerenderScreen();

    expect(openPov).toHaveBeenCalledTimes(1);
    expect(openPov).toHaveBeenCalledWith("p1");
  });

  it.each([
    ["HIDDEN", "POV này đã bị Admin ẩn."],
    ["DELETED", "POV này đã bị xoá."],
  ] as const)("says a %s POV cannot be opened", async (status, sentence) => {
    answerWith({ status });

    renderScreen();

    expect(await screen.findByText(sentence)).toBeTruthy();
    expect(screen.getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/pov"]);
  });

  it("points a replaced POV at the one now visible", async () => {
    answerWith({ status: "REPLACED", currentPovId: "p9" });

    renderScreen();

    const link = await screen.findByRole("link", { name: "Xem POV đang hiện" });
    expect(link.getAttribute("href")).toBe("/pov/p9");
  });

  it("offers no jump for a replaced POV with nothing visible now", async () => {
    answerWith({ status: "REPLACED", currentPovId: null });

    renderScreen();

    expect(await screen.findByText("POV này đã bị thay bằng một POV mới.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Xem POV đang hiện" })).toBeNull();
  });

  describe("Insight", () => {
    const OPENED = { url: "https://drive.example/v/1", embedUrl: null } as const;

    it("shows the Insight button to the submitter", async () => {
      answerWith({ status: "OK", pov: { ...POV, isMine: true }, ...OPENED });

      renderScreen();

      expect(await screen.findByRole("button", { name: "Insight" })).toBeTruthy();
    });

    it("shows the Insight button to an Admin on someone else's POV", async () => {
      session.role = "ADMIN";
      answerWith({ status: "OK", pov: POV, ...OPENED });

      renderScreen();

      expect(await screen.findByRole("button", { name: "Insight" })).toBeTruthy();
    });

    it("hides the Insight button from any other member, and never asks for the log", async () => {
      answerWith({ status: "OK", pov: POV, ...OPENED });

      renderScreen();
      await screen.findByRole("link", { name: "Mở link" });

      expect(screen.queryByRole("button", { name: "Insight" })).toBeNull();
      expect(fetchPovInsight).not.toHaveBeenCalled();
    });

    it("opens a table of viewers, newest first, once the button is pressed", async () => {
      answerWith({ status: "OK", pov: { ...POV, isMine: true }, ...OPENED });
      fetchPovInsight.mockResolvedValue({
        ok: true,
        data: {
          povId: "p1",
          lines: [
            { viewerName: "Bình", views: 3, lastViewedAt: "2026-12-14T14:05:00.000Z" },
            { viewerName: "An", views: 1, lastViewedAt: "2026-12-14T13:00:00.000Z" },
          ],
        },
      });

      renderScreen();
      fireEvent.click(await screen.findByRole("button", { name: "Insight" }));

      expect(await screen.findByText("Bình")).toBeTruthy();
      const rows = screen.getAllByRole("row").slice(1);
      expect(rows.map((row) => row.textContent)).toEqual([
        expect.stringContaining("Bình3"),
        expect.stringContaining("An1"),
      ]);
      expect(fetchPovInsight).toHaveBeenCalledWith("p1");
    });

    it("says so when nobody has viewed the POV", async () => {
      answerWith({ status: "OK", pov: { ...POV, isMine: true }, ...OPENED });
      fetchPovInsight.mockResolvedValue({ ok: true, data: { povId: "p1", lines: [] } });

      renderScreen();
      fireEvent.click(await screen.findByRole("button", { name: "Insight" }));

      expect(await screen.findByText("Chưa có ai xem POV này.")).toBeTruthy();
    });
  });

  describe("hide and delete", () => {
    const OPENED = { url: "https://drive.example/v/1", embedUrl: null } as const;

    it("shows an Admin the hide button, and the show-again button for a hidden POV", async () => {
      session.role = "ADMIN";
      answerWith({ status: "OK", pov: { ...POV, label: "HIDDEN" }, ...OPENED });

      renderScreen();

      expect(await screen.findByRole("button", { name: "Hiện lại POV" })).toBeTruthy();
      expect(screen.getByText(/Admin đã ẩn/)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Ẩn POV" })).toBeNull();
    });

    it("hides a POV for an Admin and then offers to show it again", async () => {
      session.role = "ADMIN";
      answerWith({ status: "OK", pov: POV, ...OPENED });
      setPovHidden.mockResolvedValue({ ok: true, data: { ...POV, label: "HIDDEN" } });

      renderScreen();
      fireEvent.click(await screen.findByRole("button", { name: "Ẩn POV" }));

      expect(await screen.findByRole("button", { name: "Hiện lại POV" })).toBeTruthy();
      expect(setPovHidden).toHaveBeenCalledWith("p1", true);
    });

    it("gives an ordinary member neither the hide nor the delete button on another's POV", async () => {
      answerWith({ status: "OK", pov: POV, ...OPENED });

      renderScreen();
      await screen.findByRole("link", { name: "Mở link" });

      expect(screen.queryByRole("button", { name: "Ẩn POV" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Xoá POV" })).toBeNull();
    });

    it("gives an Admin no delete button on a POV that is not theirs", async () => {
      session.role = "ADMIN";
      answerWith({ status: "OK", pov: POV, ...OPENED });

      renderScreen();
      await screen.findByRole("button", { name: "Ẩn POV" });

      expect(screen.queryByRole("button", { name: "Xoá POV" })).toBeNull();
    });

    it("deletes the submitter's own POV only after the confirmation, then leaves for the day", async () => {
      answerWith({ status: "OK", pov: { ...POV, isMine: true }, ...OPENED });
      deletePov.mockResolvedValue({ ok: true, data: undefined });

      renderScreen();
      fireEvent.click(await screen.findByRole("button", { name: "Xoá POV" }));

      expect(deletePov).not.toHaveBeenCalled();
      const dialog = await screen.findByRole("dialog");
      fireEvent.click(within(dialog).getByRole("button", { name: "Xoá POV" }));

      await waitFor(() => expect(deletePov).toHaveBeenCalledWith("p1"));
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/pov/tran/s1"));
    });
  });
});

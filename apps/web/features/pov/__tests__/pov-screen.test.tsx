// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Capability, GuildClass } from "@guild/shared/enums";
import type { PovOpenResult, PovRow } from "@guild/shared/schemas";

const { openPov, deletePov, setPovHidden, replace, session } = vi.hoisted(() => ({
  openPov: vi.fn(),
  deletePov: vi.fn(),
  setPovHidden: vi.fn(),
  replace: vi.fn(),
  session: { role: "MEMBER" as string, capabilities: [] as string[] },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

vi.mock("@/features/auth", () => ({
  useSession: () => ({ data: { role: session.role, capabilities: session.capabilities } }),
}));

// The server action is the network edge; everything above it runs for real.
vi.mock("../api/pov-api", () => ({
  openPov,
  deletePov,
  setPovHidden,
  fetchMyPovs: vi.fn(),
  fetchPovDays: vi.fn(),
  fetchPovDay: vi.fn(),
  submitPov: vi.fn(),
}));
// The guilds barrel also carries the Discord panel, whose server actions cannot load outside Next.
vi.mock("../../guilds/api/guild-discord-api", () => ({}));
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
  matchLabel: "GW 13/12 · trận 2",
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

afterEach(() => {
  cleanup();
  openPov.mockReset();
  deletePov.mockReset();
  setPovHidden.mockReset();
  replace.mockReset();
  session.role = "MEMBER";
  session.capabilities = [];
});

describe("PovScreen", () => {
  it("embeds a YouTube POV in a player", async () => {
    session.role = "ADMIN";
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
    expect(screen.getByRole("heading", { name: "GW 13/12 · trận 2" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Về các POV của ngày này/ }).getAttribute("href")).toBe(
      "/pov/tran/s1"
    );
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

  it("tells someone without the POV Capability they have no access, with the way to their own tab", async () => {
    answerWith({ status: "NO_ACCESS" });

    renderScreen();

    expect(await screen.findByText("Bạn chưa được cấp quyền xem POV.")).toBeTruthy();
    const back = screen.getByRole("link", { name: /POV của tôi/ });
    expect(back.getAttribute("href")).toBe("/pov?view=mine");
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

  it("offers the way to the POV list, not a retry, for a POV that does not exist", async () => {
    openPov.mockResolvedValue({ ok: false, message: "Không tìm thấy POV.", statusCode: 404 });

    renderScreen();

    expect(await screen.findByText("Không tìm thấy POV.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Về danh sách POV" }).getAttribute("href")).toBe("/pov");
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
  });

  it("keeps the retry for any other failure", async () => {
    openPov.mockResolvedValue({ ok: false, message: "Máy chủ lỗi.", statusCode: 500 });

    renderScreen();

    expect(await screen.findByRole("button", { name: "Thử lại" })).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  describe("POV of another Guild", () => {
    const fetchSwitch = vi.fn();
    const reload = vi.fn();
    const leave = vi.fn();

    beforeEach(() => {
      vi.stubGlobal("fetch", fetchSwitch);
      vi.stubGlobal("location", { pathname: "/pov/p1", reload, replace: leave });
      answerWith({ status: "OTHER_GUILD", guildId: "giang-ho" });
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      fetchSwitch.mockReset();
      reload.mockReset();
      leave.mockReset();
    });

    it("switches Guild and reloads the same address, loading the whole time", async () => {
      fetchSwitch.mockResolvedValue(new Response(null, { status: 204 }));

      const { container } = renderScreen();

      await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
      expect(leave).not.toHaveBeenCalled();
      expect(fetchSwitch).toHaveBeenCalledTimes(1);
      expect(fetchSwitch).toHaveBeenCalledWith(
        "/chon-bang",
        expect.objectContaining({ method: "POST", body: JSON.stringify({ guildId: "giang-ho" }) })
      );
      expect(container.querySelector('[data-slot="skeleton"]')).not.toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("shows the refusal and does not try again by itself", async () => {
      fetchSwitch.mockResolvedValue(
        Response.json({ message: "Chỉ Admin được đổi bang." }, { status: 403 })
      );

      const { rerenderScreen } = renderScreen();

      expect(await screen.findByText("Chỉ Admin được đổi bang.")).toBeTruthy();
      rerenderScreen();
      expect(fetchSwitch).toHaveBeenCalledTimes(1);
      expect(reload).not.toHaveBeenCalled();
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

    it("shows the Admin-hidden badge after hiding and drops it after showing again", async () => {
      session.role = "ADMIN";
      answerWith({ status: "OK", pov: POV, ...OPENED });
      setPovHidden.mockResolvedValueOnce({ ok: true, data: { ...POV, label: "HIDDEN" } });
      setPovHidden.mockResolvedValueOnce({ ok: true, data: { ...POV, label: "VISIBLE" } });

      renderScreen();
      await screen.findByRole("button", { name: "Ẩn POV" });
      expect(screen.queryByText("Admin đã ẩn")).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "Ẩn POV" }));
      expect(await screen.findByText("Admin đã ẩn")).toBeTruthy();

      fireEvent.click(await screen.findByRole("button", { name: "Hiện lại POV" }));
      await screen.findByRole("button", { name: "Ẩn POV" });
      expect(screen.queryByText("Admin đã ẩn")).toBeNull();
    });

    it("shows a Manager with the POV Capability the hide button, though not an Admin", async () => {
      session.role = "MANAGER";
      session.capabilities = [Capability.POV];
      answerWith({ status: "OK", pov: POV, ...OPENED });

      renderScreen();

      expect(await screen.findByRole("button", { name: "Ẩn POV" })).toBeTruthy();
    });

    it("gives a Manager without the POV Capability no hide button", async () => {
      session.role = "MANAGER";
      session.capabilities = [Capability.TEAM_BUILDER];
      answerWith({ status: "OK", pov: POV, ...OPENED });

      renderScreen();
      await screen.findByRole("link", { name: "Mở link" });

      expect(screen.queryByRole("button", { name: "Ẩn POV" })).toBeNull();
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

    it("deletes the submitter's own POV only after the confirmation, then leaves for their own tab", async () => {
      answerWith({ status: "OK", pov: { ...POV, isMine: true }, ...OPENED });
      deletePov.mockResolvedValue({ ok: true, data: undefined });

      renderScreen();
      fireEvent.click(await screen.findByRole("button", { name: "Xoá POV" }));

      expect(deletePov).not.toHaveBeenCalled();
      const dialog = await screen.findByRole("dialog");
      fireEvent.click(within(dialog).getByRole("button", { name: "Xoá POV" }));

      await waitFor(() => expect(deletePov).toHaveBeenCalledWith("p1"));
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/pov?view=mine"));
    });

    it("sends a submitter without the POV Capability back to their own tab, not the gated day", async () => {
      answerWith({ status: "OK", pov: { ...POV, isMine: true }, ...OPENED });

      renderScreen();

      const back = await screen.findByRole("link", { name: "POV của tôi" });
      expect(back.getAttribute("href")).toBe("/pov?view=mine");
      expect(screen.queryByRole("link", { name: /Về các POV của ngày này/ })).toBeNull();
    });

    it("leaves a deleting submitter with the POV Capability on the day", async () => {
      session.role = "MANAGER";
      session.capabilities = [Capability.POV];
      answerWith({ status: "OK", pov: { ...POV, isMine: true }, ...OPENED });
      deletePov.mockResolvedValue({ ok: true, data: undefined });

      renderScreen();
      fireEvent.click(await screen.findByRole("button", { name: "Xoá POV" }));
      const dialog = await screen.findByRole("dialog");
      fireEvent.click(within(dialog).getByRole("button", { name: "Xoá POV" }));

      await waitFor(() => expect(replace).toHaveBeenCalledWith("/pov/tran/s1"));
    });
  });
});

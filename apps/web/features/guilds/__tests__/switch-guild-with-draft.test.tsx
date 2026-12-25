// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ fetch: vi.fn(), toastError: vi.fn(), toastSuccess: vi.fn() }));

vi.mock("@/components/shared/toast", () => ({
  toastError: m.toastError,
  toastSuccess: m.toastSuccess,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { ROUTES } from "@/config/routes";
import { useUnsavedWork } from "@/hooks/use-unsaved-work";
import { GuildSwitcher } from "../components/guild-switcher";

(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const GIANG_HO = { id: "giang-ho", name: "Mèo Mập Giang Hồ", isLinked: true };
const LON_TON = { id: "lon-ton", name: "Mèo Mập Lon Ton", isLinked: true };
const DIALOG_TITLE = "Chuyển bang khi chưa lưu?";

let reload: () => void;

beforeEach(() => {
  reload = vi.fn();
  vi.stubGlobal("location", { pathname: ROUTES.pov, reload, replace: vi.fn() });
  vi.stubGlobal("fetch", m.fetch);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/**
 * A page holding a draft, or not.
 * @param props.dirty - Whether it has unsaved changes
 * @returns Nothing visible
 */
function Page({ dirty }: { dirty: boolean }) {
  useUnsavedWork(dirty);
  return null;
}

/**
 * Open the switcher over a page and pick the other Guild.
 * @param dirty - Whether the page has unsaved changes
 */
async function pickOtherGuild(dirty: boolean) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Page dirty={dirty} />
      <GuildSwitcher activeGuild={GIANG_HO} guilds={[GIANG_HO, LON_TON]}>
        <span>Mèo Mập Giang Hồ</span>
      </GuildSwitcher>
    </QueryClientProvider>
  );
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /Chọn bang/ }));
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("menuitemradio", { name: LON_TON.name }));
  });
}

/** Press a button of the confirmation. */
async function press(name: RegExp) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

/**
 * Fire what a reload fires.
 * @returns Whether the browser was asked to confirm
 */
function isLeaveQuestioned(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("chuyển bang khi trang có bản nháp", () => {
  it("không có bản nháp thì chuyển ngay, không hỏi", async () => {
    m.fetch.mockResolvedValue(new Response(null, { status: 204 }));

    await pickOtherGuild(false);

    expect(screen.queryByText(DIALOG_TITLE)).toBeNull();
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it("hỏi trước; Huỷ thì không gọi /chon-bang và vẫn chọn bang lại được", async () => {
    await pickOtherGuild(true);

    expect(screen.getByText(DIALOG_TITLE)).not.toBeNull();
    await press(/Ở lại/);

    expect(screen.queryByText(DIALOG_TITLE)).toBeNull();
    expect(m.fetch).not.toHaveBeenCalled();
    expect(isLeaveQuestioned()).toBe(true);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Chọn bang/ }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitemradio", { name: LON_TON.name }));
    });
    expect(screen.getByText(DIALOG_TITLE)).not.toBeNull();
  });

  it("đồng ý thì chuyển, và trình duyệt không hỏi thêm lần nữa", async () => {
    m.fetch.mockResolvedValue(new Response(null, { status: 204 }));
    let isQuestionedAtReload: boolean | null = null;
    vi.mocked(reload).mockImplementation(() => {
      isQuestionedAtReload = isLeaveQuestioned();
    });
    await pickOtherGuild(true);

    await press(/^Chuyển bang$/);

    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(m.fetch).toHaveBeenCalledWith(
      ROUTES.switchGuild,
      expect.objectContaining({ body: JSON.stringify({ guildId: LON_TON.id }) })
    );
    expect(isQuestionedAtReload).toBe(false);
  });

  it("đồng ý mà bị từ chối thì báo lỗi, giữ bản nháp và cảnh báo rời trang", async () => {
    m.fetch.mockResolvedValue(
      Response.json({ message: "Không tìm thấy bang này." }, { status: 404 })
    );
    await pickOtherGuild(true);

    await press(/^Chuyển bang$/);

    await waitFor(() => expect(screen.getByText("Không tìm thấy bang này.")).not.toBeNull());
    expect(reload).not.toHaveBeenCalled();
    expect(isLeaveQuestioned()).toBe(true);
  });
});

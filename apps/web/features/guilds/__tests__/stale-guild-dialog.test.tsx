// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ fetch: vi.fn() }));

vi.mock("@/components/shared/toast", () => ({ toastError: vi.fn(), toastSuccess: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { Dialog, DialogContent } from "@/components/ui/dialog";
import { ROUTES, tacticEditorPath } from "@/config/routes";
import { useUnsavedWork } from "@/hooks/use-unsaved-work";
import { switchGuild } from "../api/switch-guild";
import { GuildSwitcher } from "../components/guild-switcher";

(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const GIANG_HO = { id: "giang-ho", name: "Mèo Mập Giang Hồ", isLinked: true };
const LON_TON = { id: "lon-ton", name: "Mèo Mập Lon Ton", isLinked: true };
const DIALOG_TITLE = "Bang đang chọn đã đổi";

let reload: () => void;
let replace: (url: string) => void;
/** Another tab of the same browser. */
let otherTab: BroadcastChannel;
/** What the other tab was told. */
let heard: unknown[];
/** The Guild the server says the cookie points at. */
let serverGuildId: string;

beforeEach(() => {
  reload = vi.fn();
  replace = vi.fn();
  serverGuildId = GIANG_HO.id;
  heard = [];
  otherTab = new BroadcastChannel("active-guild");
  otherTab.onmessage = (event) => heard.push(event.data);
  m.fetch.mockImplementation(async (_url: string, init?: RequestInit) =>
    init?.method === "POST"
      ? new Response(null, { status: 204 })
      : Response.json({ guildId: serverGuildId })
  );
  vi.stubGlobal("location", { pathname: ROUTES.pov, reload, replace });
  vi.stubGlobal("fetch", m.fetch);
});

afterEach(() => {
  cleanup();
  otherTab.close();
  vi.unstubAllGlobals();
});

/**
 * A page holding a draft in a text field, or not.
 * @param props.dirty - Whether it has unsaved changes
 * @returns The field
 */
function Page({ dirty }: { dirty: boolean }) {
  useUnsavedWork(dirty);
  return <input aria-label="Tên đội" defaultValue="Đội nháp" />;
}

/**
 * A tab showing Giang Hồ.
 * @param dirty - Whether the page has unsaved changes
 * @param inDialog - Whether the draft sits in an open dialog
 */
function openTab({ dirty = false, inDialog = false } = {}) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      {inDialog ? (
        <Dialog open>
          <DialogContent>
            <Page dirty={dirty} />
          </DialogContent>
        </Dialog>
      ) : (
        <Page dirty={dirty} />
      )}
      <GuildSwitcher activeGuild={GIANG_HO} guilds={[GIANG_HO, LON_TON]}>
        <span>{GIANG_HO.name}</span>
      </GuildSwitcher>
    </QueryClientProvider>
  );
}

/** The other tab switches to a Guild. */
async function otherTabSwitches(guildId: string) {
  await act(async () => {
    otherTab.postMessage(guildId);
    // A BroadcastChannel delivers on a later macrotask.
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

/** The tab comes back from the background. */
async function wakeTab() {
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

/** Press a button of the dialog. */
async function press(name: RegExp) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

/**
 * Press Ctrl+S on the page behind the dialog.
 * @returns Whether a screen's shortcut heard it
 */
function isShortcutHeard(): boolean {
  const onKey = vi.fn();
  window.addEventListener("keydown", onKey);
  fireEvent.keyDown(document.body, { key: "s", ctrlKey: true });
  window.removeEventListener("keydown", onKey);
  return onKey.mock.calls.length > 0;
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

describe("tab còn ở bang cũ", () => {
  it("tab khác chuyển bang thì phủ hộp thoại không tắt được, chặn phím tắt lưu", async () => {
    openTab();
    expect(isShortcutHeard()).toBe(true);

    await otherTabSwitches(LON_TON.id);

    expect(screen.getByText(DIALOG_TITLE)).not.toBeNull();
    expect(screen.getByRole("dialog").textContent).toContain(LON_TON.name);
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(isShortcutHeard()).toBe(false);
    await act(async () => {
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    });
    expect(screen.getByText(DIALOG_TITLE)).not.toBeNull();
  });

  it("đang hiện hộp thoại thì không tự tải lại dữ liệu bang khác vào trang", async () => {
    openTab();

    await otherTabSwitches(LON_TON.id);
    expect(focusManager.isFocused()).toBe(false);

    await otherTabSwitches(GIANG_HO.id);
    expect(focusManager.isFocused()).toBe(true);
  });

  it("Tải lại ở trang chi tiết thì về trang chính, không bị trình duyệt hỏi thêm", async () => {
    vi.stubGlobal("location", { pathname: tacticEditorPath("t1"), reload, replace });
    openTab({ dirty: true });
    await otherTabSwitches(LON_TON.id);
    expect(screen.getByRole("dialog").textContent).toContain("chưa lưu");

    await press(/Tải lại/);

    expect(replace).toHaveBeenCalledWith(ROUTES.tactics);
    expect(isLeaveQuestioned()).toBe(false);
  });

  it("Quay về thì đặt lại cookie, giữ bản nháp và báo cho tab kia", async () => {
    openTab({ dirty: true });
    fireEvent.change(screen.getByLabelText("Tên đội"), { target: { value: "Đội mới" } });
    await otherTabSwitches(LON_TON.id);

    await press(/Quay về Mèo Mập Giang Hồ/);

    await waitFor(() => expect(screen.queryByText(DIALOG_TITLE)).toBeNull());
    expect(m.fetch).toHaveBeenCalledWith(
      ROUTES.switchGuild,
      expect.objectContaining({ body: JSON.stringify({ guildId: GIANG_HO.id }) })
    );
    await waitFor(() => expect(heard).toContain(GIANG_HO.id));
    expect(screen.getByLabelText<HTMLInputElement>("Tên đội").value).toBe("Đội mới");
    expect(isLeaveQuestioned()).toBe(true);
    expect(reload).not.toHaveBeenCalled();
  });

  it("bản nháp trong một hộp thoại đang mở cũng còn sau khi Quay về", async () => {
    openTab({ inDialog: true });
    fireEvent.change(screen.getByLabelText("Tên đội"), { target: { value: "Đội mới" } });
    await otherTabSwitches(LON_TON.id);

    await press(/Quay về/);

    await waitFor(() => expect(screen.queryByText(DIALOG_TITLE)).toBeNull());
    expect(screen.getByLabelText<HTMLInputElement>("Tên đội").value).toBe("Đội mới");
  });

  it("tab đang ở đúng bang mới thì không hiện hộp thoại", async () => {
    openTab();

    await otherTabSwitches(GIANG_HO.id);

    expect(screen.queryByText(DIALOG_TITLE)).toBeNull();
  });

  it("lỡ tin lúc ngủ nền thì so lại bang khi được mở lại", async () => {
    openTab();
    await wakeTab();
    expect(screen.queryByText(DIALOG_TITLE)).toBeNull();

    serverGuildId = LON_TON.id;
    await wakeTab();

    expect(screen.getByText(DIALOG_TITLE)).not.toBeNull();
    expect(m.fetch).toHaveBeenCalledWith(ROUTES.switchGuild);
  });

  it("chuyển bang ở tab này thì báo cho các tab khác; bị từ chối thì không", async () => {
    await switchGuild(LON_TON.id);
    await waitFor(() => expect(heard).toEqual([LON_TON.id]));

    m.fetch.mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(switchGuild("nope")).rejects.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(heard).toEqual([LON_TON.id]);
  });
});

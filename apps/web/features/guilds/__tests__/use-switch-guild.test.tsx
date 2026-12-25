// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ fetch: vi.fn(), toastError: vi.fn() }));

vi.mock("@/components/shared/toast", () => ({ toastError: m.toastError }));

import {
  ROUTES,
  catRaceEventPath,
  povDayPath,
  povPath,
  tacticEditorPath,
} from "@/config/routes";
import { useSwitchGuild } from "../hooks/use-switch-guild";

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * Run the hook under a query client and a fake location.
 * @param pathname - Path of the page the switch happens on
 * @returns The hook result and the `reload` and `replace` spies
 */
function setup(pathname: string = ROUTES.pov) {
  const reload = vi.fn();
  const replace = vi.fn();
  vi.stubGlobal("location", { pathname, reload, replace });
  vi.stubGlobal("fetch", m.fetch);
  const client = new QueryClient();
  const { result } = renderHook(() => useSwitchGuild(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });

  return { result, reload, replace };
}

describe("useSwitchGuild", () => {
  it("lưu bang qua route /chon-bang rồi tải lại trang (reload giữ địa chỉ và xoá cache)", async () => {
    m.fetch.mockResolvedValue(new Response(null, { status: 204 }));
    const { result, reload, replace } = setup();

    act(() => result.current.switchGuild("lon-ton"));

    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(m.fetch).toHaveBeenCalledWith(
      ROUTES.switchGuild,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ guildId: "lon-ton" }),
      })
    );
    expect(replace).not.toHaveBeenCalled();
  });

  it.each([
    [tacticEditorPath("t1"), ROUTES.tactics],
    [catRaceEventPath("r1"), ROUTES.catRace],
    [povPath("p1"), ROUTES.pov],
    [povDayPath("s1"), ROUTES.pov],
  ])(
    "đang ở trang chi tiết %s thì về %s, vì id đó không có ở bang mới",
    async (pathname, section) => {
      m.fetch.mockResolvedValue(new Response(null, { status: 204 }));
      const { result, reload, replace } = setup(pathname);

      act(() => result.current.switchGuild("lon-ton"));

      await waitFor(() => expect(replace).toHaveBeenCalledWith(section));
      expect(reload).not.toHaveBeenCalled();
    }
  );

  it("bị từ chối thì báo lỗi và không tải lại", async () => {
    m.fetch.mockResolvedValue(
      Response.json({ message: "Không tìm thấy bang này." }, { status: 404 })
    );
    const { result, reload, replace } = setup();

    act(() => result.current.switchGuild("nope"));

    await waitFor(() =>
      expect(m.toastError).toHaveBeenCalledWith("Không tìm thấy bang này.")
    );
    expect(reload).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("câu trả lời không có lời (vd. trang HTML) thì báo câu chung", async () => {
    m.fetch.mockResolvedValue(new Response("<html>", { status: 500 }));
    const { result, reload, replace } = setup();

    act(() => result.current.switchGuild("lon-ton"));

    await waitFor(() =>
      expect(m.toastError).toHaveBeenCalledWith(
        "Không đổi được bang, vui lòng thử lại."
      )
    );
    expect(reload).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });
});

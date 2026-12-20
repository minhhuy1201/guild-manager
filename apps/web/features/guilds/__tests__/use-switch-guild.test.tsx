// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ setActiveGuild: vi.fn(), toastError: vi.fn() }));

vi.mock("../api/switch-guild-action", () => ({
  setActiveGuild: m.setActiveGuild,
}));
vi.mock("@/components/shared/toast", () => ({ toastError: m.toastError }));

import { useSwitchGuild } from "../hooks/use-switch-guild";

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * Run the hook under a query client and a fake location.
 * @returns The hook result and the `assign` spy
 */
function setup() {
  const assign = vi.fn();
  vi.stubGlobal("location", { reload: assign });
  const client = new QueryClient();
  const { result } = renderHook(() => useSwitchGuild(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });

  return { result, assign };
}

describe("useSwitchGuild", () => {
  it("lưu bang rồi tải lại trang đang mở (reload giữ nguyên địa chỉ và xoá cache)", async () => {
    m.setActiveGuild.mockResolvedValue({ ok: true, data: undefined });
    const { result, assign } = setup();

    act(() => result.current.switchGuild("lon-ton"));

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(m.setActiveGuild).toHaveBeenCalledWith("lon-ton");
  });

  it("bị từ chối thì báo lỗi và không tải lại", async () => {
    m.setActiveGuild.mockResolvedValue({
      ok: false,
      message: "Không tìm thấy bang này.",
      statusCode: 404,
    });
    const { result, assign } = setup();

    act(() => result.current.switchGuild("nope"));

    await waitFor(() =>
      expect(m.toastError).toHaveBeenCalledWith("Không tìm thấy bang này.")
    );
    expect(assign).not.toHaveBeenCalled();
  });
});

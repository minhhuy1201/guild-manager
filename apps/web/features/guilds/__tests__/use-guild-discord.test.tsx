// @vitest-environment jsdom
import { act, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderQueryHook } from "@/lib/__tests__/render-query-hook";

const m = vi.hoisted(() => ({
  fetchGuildDiscordConfig: vi.fn(),
  fetchDiscordServerOptions: vi.fn(),
  fetchClassRoles: vi.fn(),
  updateGuildDiscordConfig: vi.fn(),
  updateClassRoles: vi.fn(),
}));

vi.mock("../api/guild-discord-api", () => m);

import {
  useClassRoles,
  useDiscordServerOptions,
  useGuildDiscordConfig,
  useUpdateClassRoles,
  useUpdateGuildDiscordConfig,
} from "../hooks/use-guild-discord";

describe("use-guild-discord", () => {
  it("useGuildDiscordConfig: trả cấu hình của bang đang hoạt động", async () => {
    m.fetchGuildDiscordConfig.mockResolvedValue({ ok: true, data: { guildId: "giang-ho" } });

    const { result } = renderQueryHook(() => useGuildDiscordConfig());

    await waitFor(() => expect(result.current.data).toEqual({ guildId: "giang-ho" }));
  });

  it("useDiscordServerOptions: không thử lại khi Discord lỗi", async () => {
    m.fetchDiscordServerOptions.mockResolvedValue({
      ok: false,
      message: "Không lấy được danh sách",
      statusCode: 502,
    });

    const { result } = renderQueryHook(() => useDiscordServerOptions());

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(m.fetchDiscordServerOptions).toHaveBeenCalledTimes(1);
  });

  it("useClassRoles: chỉ gọi API khi người xem là Admin", async () => {
    m.fetchClassRoles.mockResolvedValue({ ok: true, data: { CUU_LINH: null } });

    const off = renderQueryHook(() => useClassRoles(false));
    expect(off.result.current.fetchStatus).toBe("idle");
    expect(m.fetchClassRoles).not.toHaveBeenCalled();

    const on = renderQueryHook(() => useClassRoles(true));
    await waitFor(() => expect(on.result.current.data).toEqual({ CUU_LINH: null }));
  });

  it("useUpdateGuildDiscordConfig: lưu xong trả cấu hình đã lưu", async () => {
    m.updateGuildDiscordConfig.mockResolvedValue({ ok: true, data: { roleId: "1" } });
    const { result } = renderQueryHook(() => useUpdateGuildDiscordConfig());
    const input = { roleId: "1", channels: {} } as never;

    await act(async () => {
      await expect(result.current.mutateAsync(input)).resolves.toEqual({ roleId: "1" });
    });
    expect(m.updateGuildDiscordConfig).toHaveBeenCalledWith(input);
  });

  it("useUpdateClassRoles: bị từ chối thì mutateAsync ném lỗi mang message của backend", async () => {
    m.updateClassRoles.mockResolvedValue({
      ok: false,
      message: "Role này đang là role của một bang.",
      statusCode: 409,
    });
    const { result } = renderQueryHook(() => useUpdateClassRoles());

    await act(async () => {
      await expect(result.current.mutateAsync({} as never)).rejects.toThrow(
        "Role này đang là role của một bang."
      );
    });
  });
});

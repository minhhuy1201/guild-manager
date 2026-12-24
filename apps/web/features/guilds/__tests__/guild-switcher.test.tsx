// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ switchGuild: vi.fn() }));

vi.mock("../hooks/use-switch-guild", () => ({
  useSwitchGuild: () => ({
    switchGuild: m.switchGuild,
    switchAndDiscard: vi.fn(),
    isSwitching: false,
  }),
}));

import { GuildSwitcher } from "../components/guild-switcher";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

afterEach(cleanup);

const GIANG_HO = { id: "giang-ho", name: "Mèo Mập Giang Hồ", isLinked: true };
const LON_TON = { id: "lon-ton", name: "Mèo Mập Lon Ton", isLinked: true };

/**
 * Open the switcher on Giang Hồ.
 */
async function openSwitcher() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GuildSwitcher activeGuild={GIANG_HO} guilds={[GIANG_HO, LON_TON]}>
        <span>Mèo Mập Giang Hồ</span>
      </GuildSwitcher>
    </QueryClientProvider>
  );
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /Chọn bang/ }));
  });
}

describe("GuildSwitcher", () => {
  it("chọn bang còn lại thì gọi đổi bang với id của nó", async () => {
    await openSwitcher();

    await act(async () => {
      fireEvent.click(screen.getByRole("menuitemradio", { name: "Mèo Mập Lon Ton" }));
    });

    expect(m.switchGuild).toHaveBeenCalledWith("lon-ton");
  });

  it("chọn lại bang đang mở thì không tải lại trang", async () => {
    await openSwitcher();

    await act(async () => {
      fireEvent.click(screen.getByRole("menuitemradio", { name: "Mèo Mập Giang Hồ" }));
    });

    expect(m.switchGuild).not.toHaveBeenCalled();
  });
});

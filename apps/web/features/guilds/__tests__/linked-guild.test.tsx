// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ fetch: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: m.replace }) }));

import { LinkedGuild } from "../components/linked-guild";

const reload = vi.fn();

beforeEach(() => {
  m.fetch.mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", m.fetch);
  vi.stubGlobal("location", {
    href: "http://web.test/diem-danh?bang=lon-ton&error=x",
    reload,
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/**
 * Render the component.
 * @param guildId - The Guild to move to, null when the link moves nobody
 */
function renderLink(guildId: string | null) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <LinkedGuild guildId={guildId} />
    </QueryClientProvider>
  );
}

describe("LinkedGuild", () => {
  it("chuyển sang bang của link rồi tải lại, chưa bỏ tham số", async () => {
    renderLink("lon-ton");

    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(JSON.parse(m.fetch.mock.calls[0][1].body)).toEqual({ guildId: "lon-ton" });
    expect(m.replace).not.toHaveBeenCalled();
  });

  it("không phải chuyển thì chỉ bỏ tham số bang, giữ tham số khác", () => {
    renderLink(null);

    expect(m.replace).toHaveBeenCalledWith("/diem-danh?error=x", { scroll: false });
    expect(m.fetch).not.toHaveBeenCalled();
  });

  it("chuyển không được thì báo lỗi kèm nút thử lại", async () => {
    m.fetch.mockResolvedValue(Response.json({ message: "Không đổi được." }, { status: 500 }));

    renderLink("lon-ton");

    expect(await screen.findByText("Không đổi được.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
  });
});

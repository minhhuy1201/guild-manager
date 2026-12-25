// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toastSuccess } from "@/components/shared/toast";
import { ManualAnnouncementPanel } from "../manual-announcement-panel";

const links = vi.hoisted(() => ({ current: { data: undefined } as unknown }));

vi.mock("../../hooks/use-announcement-links", () => ({
  useAnnouncementLinks: () => links.current,
}));
vi.mock("@/components/shared/toast", () => ({
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

const SESSION = {
  isGuildWar: false,
  dateTime: "2026-08-19T13:30:00.000Z",
  matchCount: 2,
};
const FAILED = { error: "Bot lỗi", images: ["data:image/webp;base64,AA"] };

const writeText = vi.fn().mockResolvedValue(undefined);

beforeEach(() => {
  writeText.mockClear();
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
});

afterEach(cleanup);

/**
 * Render the panel with the hook answering the given data.
 * @param data - The two ids the hook returns
 */
function renderPanel(data: { guildRoleId: string | null; baoBanChannelId: string | null }) {
  links.current = { data, isError: false };
  render(<ManualAnnouncementPanel failed={FAILED} session={SESSION} note="" />);
}

describe("ManualAnnouncementPanel - cấu hình bang", () => {
  it("đủ role và kênh thì copy text ping role và link kênh của bang", async () => {
    renderPanel({ guildRoleId: "111", baoBanChannelId: "222" });

    fireEvent.click(screen.getByRole("button", { name: /Sao chép nội dung/ }));

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toContain("<@&111>");
    expect(text).toContain("<#222>");
  });

  it("chép xong thì toast ghi Đã sao chép nội dung thông báo.", async () => {
    renderPanel({ guildRoleId: "111", baoBanChannelId: "222" });

    fireEvent.click(screen.getByRole("button", { name: /Sao chép nội dung/ }));

    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith("Đã sao chép nội dung thông báo.")
    );
  });

  it("thiếu role thì nói thiếu role bang, chỉ chỗ chọn, không cho copy", () => {
    renderPanel({ guildRoleId: null, baoBanChannelId: "222" });

    expect(screen.getByText(/chưa chọn role bang/)).toBeTruthy();
    expect(screen.getByText(/tab "Bang hội"/)).toBeTruthy();
    const copy = screen.getByRole("button", { name: /Sao chép nội dung/ });
    expect((copy as HTMLButtonElement).disabled).toBe(true);
  });

  it("thiếu kênh thì nói thiếu kênh Báo bận, không cho copy", () => {
    renderPanel({ guildRoleId: "111", baoBanChannelId: null });

    expect(screen.getByText(/chưa chọn kênh Báo bận/)).toBeTruthy();
    const copy = screen.getByRole("button", { name: /Sao chép nội dung/ });
    expect((copy as HTMLButtonElement).disabled).toBe(true);
  });
});

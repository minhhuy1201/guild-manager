import { isValidElement, type ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import { ErrorNotice } from "@/components/shared/error-notice";
import { ROUTES } from "@/config/routes";
import { AttendanceScreen } from "@/features/attendance";
import { loginErrorMessage } from "@/features/auth";
import { LinkedGuild } from "@/features/guilds";
import { WEB_AUTH_ERROR } from "@/features/auth/core";

vi.mock("server-only", () => ({}));

const getActor = vi.fn();
const getMe = vi.fn();

vi.mock("@/features/auth/server", () => ({
  getActor: () => getActor(),
  getMe: () => getMe(),
}));

/** Stand-in for `next/navigation`'s `redirect`, which throws to unwind the render. */
class Redirected extends Error {
  constructor(readonly target: string) {
    super(`redirect: ${target}`);
  }
}

vi.mock("next/navigation", () => ({
  redirect: (target: string) => {
    throw new Redirected(target);
  },
}));

vi.mock("@/features/attendance", () => ({ AttendanceScreen: () => null }));
vi.mock("@/features/guilds", async () => ({
  ...(await import("@/features/guilds/lib/linked-guild-target")),
  LinkedGuild: () => null,
}));
vi.mock("@/components/shared/error-notice", () => ({ ErrorNotice: () => null }));

const AttendancePage = (await import("../diem-danh/page")).default;

const ACTOR = { discordId: "1", role: "MEMBER", capabilities: [] };

/**
 * Render the page and list the elements it composed.
 * @param error - The `?error=` the page was opened with
 * @param bang - The `?bang=` of a link posted by the bot
 * @returns The fragment's element children
 */
async function renderPage(error?: string, bang?: string): Promise<ReactElement[]> {
  const page = await AttendancePage({ searchParams: Promise.resolve({ error, bang }) });
  const children = (page.props as { children: unknown[] }).children;

  return children.filter(isValidElement);
}

describe("Trang điểm danh", () => {
  it("không có phiên thì đẩy về đăng nhập", async () => {
    getActor.mockResolvedValue(null);

    await expect(renderPage()).rejects.toEqual(new Redirected(ROUTES.login));
  });

  it("có phiên thì hiện màn điểm danh cho đúng người xem", async () => {
    getActor.mockResolvedValue(ACTOR);

    const [screen, ...rest] = await renderPage();

    expect(rest).toHaveLength(0);
    expect(screen.type).toBe(AttendanceScreen);
    expect(screen.props).toEqual({ actor: ACTOR });
  });

  it("bị trang khác đẩy về kèm lỗi thì báo lỗi phía trên màn điểm danh", async () => {
    getActor.mockResolvedValue(ACTOR);

    const [notice, screen] = await renderPage(WEB_AUTH_ERROR.notGranted);

    expect(notice.type).toBe(ErrorNotice);
    expect(notice.props).toEqual({
      message: loginErrorMessage(WEB_AUTH_ERROR.notGranted),
    });
    expect(screen.type).toBe(AttendanceScreen);
  });

  describe("mở từ link Discord mang bang", () => {
    const ME = {
      ok: true,
      data: { activeGuild: { id: "giang-ho" }, guilds: [{ id: "giang-ho" }, { id: "lon-ton" }] },
    };

    /**
     * Open the page from a link as one role.
     * @param role - The viewer's role
     * @param bang - The Guild the link names
     * @returns The elements composed
     */
    function openAs(role: string, bang: string): Promise<ReactElement[]> {
      getActor.mockResolvedValue({ ...ACTOR, role });
      getMe.mockResolvedValue(ME);

      return renderPage(undefined, bang);
    }

    it("Admin đang ở bang khác thì chuyển bang, chưa hiện bảng của bang cũ", async () => {
      const [link, ...rest] = await openAs("ADMIN", "lon-ton");

      expect(link.type).toBe(LinkedGuild);
      expect(link.props).toEqual({ guildId: "lon-ton" });
      expect(rest).toHaveLength(0);
    });

    it.each([
      ["Admin đã ở đúng bang", "ADMIN", "giang-ho"],
      ["Admin với slug lạ", "ADMIN", "bang-la"],
      ["thành viên", "MEMBER", "lon-ton"],
      ["Đương Gia", "GUILD_LEADER", "lon-ton"],
    ])("%s thì không chuyển, chỉ bỏ tham số và hiện điểm danh", async (_name, role, bang) => {
      const [link, screen] = await openAs(role, bang);

      expect(link.type).toBe(LinkedGuild);
      expect(link.props).toEqual({ guildId: null });
      expect(screen.type).toBe(AttendanceScreen);
    });

    it("không đọc được phiên thì giữ nguyên địa chỉ để tải lại còn chuyển", async () => {
      getActor.mockResolvedValue(ACTOR);
      getMe.mockResolvedValue({ ok: false, message: "Máy chủ lỗi.", statusCode: 500 });

      const [screen, ...rest] = await renderPage(undefined, "lon-ton");

      expect(screen.type).toBe(AttendanceScreen);
      expect(rest).toHaveLength(0);
    });
  });
});

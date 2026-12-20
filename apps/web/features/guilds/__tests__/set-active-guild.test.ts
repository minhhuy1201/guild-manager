import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const auth = vi.hoisted(() => ({
  fetchMe: vi.fn(),
  setActiveGuildCookie: vi.fn(),
}));

vi.mock("@/features/auth/server", () => auth);

const { setActiveGuild } = await import("../api/set-active-guild");

const ME = {
  ok: true,
  data: {
    guilds: [
      { id: "giang-ho", name: "Mèo Mập Giang Hồ", isLinked: true },
      { id: "lon-ton", name: "Mèo Mập Lon Ton", isLinked: true },
    ],
  },
};

beforeEach(() => {
  auth.fetchMe.mockResolvedValue(ME);
});

describe("setActiveGuild", () => {
  it("ghi cookie khi bang nằm trong danh sách của Admin", async () => {
    await expect(setActiveGuild("lon-ton")).resolves.toEqual({
      ok: true,
      data: undefined,
    });
    expect(auth.setActiveGuildCookie).toHaveBeenCalledWith("lon-ton");
  });

  it("slug lạ thì từ chối, không ghi cookie (cookie xấu làm API trả 400 mọi request)", async () => {
    await expect(setActiveGuild("la-hoac")).resolves.toMatchObject({
      ok: false,
      statusCode: 404,
    });
    expect(auth.setActiveGuildCookie).not.toHaveBeenCalled();
  });

  it("người không phải Admin có danh sách rỗng nên không đặt được bang", async () => {
    auth.fetchMe.mockResolvedValue({ ok: true, data: { guilds: [] } });

    await expect(setActiveGuild("lon-ton")).resolves.toMatchObject({ ok: false });
    expect(auth.setActiveGuildCookie).not.toHaveBeenCalled();
  });

  it("phiên hết hạn thì trả lại lỗi 401 của /auth/me", async () => {
    auth.fetchMe.mockResolvedValue({ ok: false, message: "Hết phiên", statusCode: 401 });

    await expect(setActiveGuild("lon-ton")).resolves.toEqual({
      ok: false,
      message: "Hết phiên",
      statusCode: 401,
    });
  });

  it("không phải Server Action: ghi cookie rồi reload bằng action thì cắt ngang luồng render", () => {
    const source = readFileSync(
      join(__dirname, "../api/set-active-guild.ts"),
      "utf8"
    );

    expect(source).not.toMatch(/^\s*["']use server["']/m);
  });
});

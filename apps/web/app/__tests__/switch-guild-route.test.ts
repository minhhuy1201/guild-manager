import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ROUTES } from "@/config/routes";

vi.mock("server-only", () => ({}));

const setActiveGuild = vi.hoisted(() => vi.fn());

vi.mock("@/features/guilds/server", () => ({ setActiveGuild }));

import { POST } from "../chon-bang/route";

/**
 * Post a body to the route.
 * @param body - The raw request body
 * @returns The route's response
 */
function post(body: string) {
  return POST(
    new NextRequest(`https://guild.test${ROUTES.switchGuild}`, {
      method: "POST",
      body,
    })
  );
}

describe("Route chọn bang", () => {
  beforeEach(() => {
    setActiveGuild.mockReset().mockResolvedValue({ ok: true, data: undefined });
  });

  it("ghi bang rồi trả 204 không thân: không có bản render nào để lần tải lại cắt ngang", async () => {
    const response = await post(JSON.stringify({ guildId: "lon-ton" }));

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(setActiveGuild).toHaveBeenCalledWith("lon-ton");
  });

  it("bị từ chối thì trả đúng mã và lời của lý do", async () => {
    setActiveGuild.mockResolvedValue({
      ok: false,
      message: "Không tìm thấy bang này.",
      statusCode: 404,
    });

    const response = await post(JSON.stringify({ guildId: "la-hoac" }));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      message: "Không tìm thấy bang này.",
    });
  });

  it.each(["không phải json", JSON.stringify({ guildId: "" }), "{}"])(
    "thân sai (%s) thì trả 400, không đụng tới cookie",
    async (body) => {
      const response = await post(body);

      expect(response.status).toBe(400);
      expect(setActiveGuild).not.toHaveBeenCalled();
    }
  );
});

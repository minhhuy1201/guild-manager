import { beforeEach, describe, expect, it, vi } from "vitest";

import { GUILD_HEADER } from "@guild/shared/schemas";

import { ApiError } from "@/lib/api-client";

/**
 * `session.ts` carries `import "server-only"` and reads cookies through `next/headers`, neither of
 * which loads in this environment. Both are mocked so the one rule worth testing - what a Server
 * Action sees when the access token is gone - can be exercised without a browser or a request.
 */
vi.mock("server-only", () => ({}));

const cookieStore = { get: vi.fn() };

vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve(cookieStore),
}));

const { authHeader, guildHeader } = await import("../session");

describe("authHeader", () => {
  beforeEach(() => {
    cookieStore.get.mockReset();
  });

  /**
   * Serve cookies by name, as the real store does.
   * @param jar - Cookie values by name
   */
  function setCookies(jar: Record<string, string>) {
    cookieStore.get.mockImplementation((name: string) =>
      name in jar ? { value: jar[name] } : undefined
    );
  }

  it("gắn Bearer token khi cookie còn access token", async () => {
    setCookies({ access_token: "access-token-gia" });

    await expect(authHeader()).resolves.toEqual({
      Authorization: "Bearer access-token-gia",
    });
  });

  it("Admin đã chọn bang thì mọi lời gọi mang thêm GUILD_HEADER", async () => {
    setCookies({ access_token: "access-token-gia", active_guild: "lon-ton" });

    await expect(authHeader()).resolves.toEqual({
      Authorization: "Bearer access-token-gia",
      [GUILD_HEADER]: "lon-ton",
    });
  });

  it("chưa chọn bang thì không gửi header", async () => {
    setCookies({});

    await expect(guildHeader()).resolves.toEqual({});
  });

  it("thiếu access token thì ném ApiError 401 với câu hiện cho người dùng", async () => {
    cookieStore.get.mockReturnValue(undefined);

    // The four feature modules used to hold a copy of this each; the wording is what the UI shows
    // verbatim, so it is asserted rather than left to a snapshot.
    const error = await authHeader().catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe(
      "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại."
    );
    // 401 specifically: `isSessionExpired` keys the recovery flow off this status.
    expect((error as ApiError).statusCode).toBe(401);
  });
});

import { describe, expect, it, vi } from "vitest";

import type { AuthTokens } from "@guild/shared/schemas";

import {
  ACCESS_TOKEN_COOKIE,
  ACTIVE_GUILD_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from "../../core";

vi.mock("server-only", () => ({}));

const cookieStore = vi.hoisted(() => ({ set: vi.fn(), delete: vi.fn() }));

vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve(cookieStore),
}));

const { createSession } = await import("../session");

describe("createSession", () => {
  // A session that expired without a sign-out leaves the pick behind, and the next Admin on the
  // same browser must not open on it. Both the callback and the registration step sign in here.
  it("đăng nhập mới thì ghi cặp token và quên bang đang chọn", async () => {
    await createSession({
      accessToken: "access",
      refreshToken: "refresh",
    } as AuthTokens);

    expect(cookieStore.set.mock.calls.map(([name]) => name)).toEqual([
      ACCESS_TOKEN_COOKIE,
      REFRESH_TOKEN_COOKIE,
    ]);
    expect(cookieStore.delete).toHaveBeenCalledWith(ACTIVE_GUILD_COOKIE);
  });
});

import { NextRequest } from "next/server";
import { GuildClass, GuildRole } from "@guild/shared/enums";
import type { AuthTokens } from "@guild/shared/schemas";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_MAX_AGE,
  ACTIVE_GUILD_COOKIE,
  REFRESH_TOKEN_COOKIE,
  WEB_AUTH_ERROR,
} from "@/features/auth/core";
import {
  DEFAULT_PAYLOAD,
  MEMBER_PAYLOAD,
  expiresIn,
  signToken,
} from "@/features/auth/core/__tests__/sign-token";

import { ROUTES } from "@/config/routes";
import { proxy } from "@/proxy";

const SECRET = "secret-du-dai-cho-hmac-sha256-trong-test";

const refreshRequest = vi.hoisted(() => vi.fn());

vi.mock("@/features/auth/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/auth/core")>()),
  refreshRequest,
}));

/** The Guild of the signed-in Admin below. */
const GIANG_HO = { id: "giang-ho", name: "Mèo Mập Giang Hồ", isLinked: true };

/** The token pair the API returns on a successful refresh. */
const RENEWED: AuthTokens = {
  accessToken: "access-moi",
  refreshToken: "refresh-moi",
  user: {
    discordId: "999888777666555444",
    discordUsername: "meobeo",
    discordAvatar: "a1b2c3d4e5f6",
    role: GuildRole.ADMIN,
    capabilities: [],
    grantedCommands: [],
    character: {
      id: "meo-beo-k7ma3x",
      name: "Mèo Béo",
      guildClass: GuildClass.THIET_Y,
    },
    homeGuild: GIANG_HO,
    activeGuild: GIANG_HO,
    guilds: [GIANG_HO],
  },
};

/**
 * Build a NextRequest carrying session cookies.
 * @param path - Path of the request
 * @param cookies - Access/refresh tokens to attach
 * @returns A request ready to hand to `proxy()`
 */
function request(
  path: string,
  cookies: { access?: string; refresh?: string } = {}
): NextRequest {
  const req = new NextRequest(new URL(path, "https://guild.test"));

  if (cookies.access) req.cookies.set(ACCESS_TOKEN_COOKIE, cookies.access);
  if (cookies.refresh) req.cookies.set(REFRESH_TOKEN_COOKIE, cookies.refresh);

  return req;
}

/**
 * Sign a valid/expired token with SECRET.
 * @param secondsToExpiry - Seconds until expiry; negative means already expired
 * @param payload - Base payload, an admin by default
 * @returns The three-part token
 */
function token(
  secondsToExpiry: number,
  payload: Record<string, unknown> = DEFAULT_PAYLOAD
): Promise<string> {
  return signToken({
    payload: { ...payload, exp: expiresIn(secondsToExpiry) },
    secret: SECRET,
  });
}

describe("proxy", () => {
  beforeEach(() => {
    process.env.AUTH_SECRET = SECRET;
    refreshRequest.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("cho qua và không gọi refresh khi access token còn hạn", async () => {
    const response = await proxy(
      request(ROUTES.teamBuilder, { access: await token(3600) })
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(refreshRequest).not.toHaveBeenCalled();
  });

  it("gia hạn phiên và ghi cookie mới lên cả request lẫn response", async () => {
    const refresh = await token(3600);
    const req = request(ROUTES.teamBuilder, {
      access: await token(-10),
      refresh,
    });
    refreshRequest.mockResolvedValue(RENEWED);

    const response = await proxy(req);

    expect(refreshRequest).toHaveBeenCalledWith(refresh);
    // Written into the request so this very render reads the new token.
    expect(req.cookies.get(ACCESS_TOKEN_COOKIE)?.value).toBe(
      RENEWED.accessToken
    );
    expect(req.cookies.get(REFRESH_TOKEN_COOKIE)?.value).toBe(
      RENEWED.refreshToken
    );
    // Written into the response so the browser keeps it for later requests.
    expect(response.cookies.get(ACCESS_TOKEN_COOKIE)?.value).toBe(
      RENEWED.accessToken
    );
    expect(response.cookies.get(REFRESH_TOKEN_COOKIE)?.value).toBe(
      RENEWED.refreshToken
    );
  });

  // The token's role can be a day old, so a Member token may belong to someone promoted since. The
  // proxy lets every signed-in user reach the page, which checks the Capability against /auth/me.
  it("cho bang chúng đi tiếp tới route quản lý, trang tự xét Capability", async () => {
    const response = await proxy(
      request(ROUTES.teamBuilder, {
        access: await token(3600, MEMBER_PAYLOAD),
      })
    );

    expect(response.status).toBe(200);
  });

  it("cho bang chúng vào trang điểm danh", async () => {
    const response = await proxy(
      request(ROUTES.attendance, {
        access: await token(3600, MEMBER_PAYLOAD),
      })
    );

    expect(response.status).toBe(200);
  });

  it("đưa người đã đăng nhập gõ trần tên miền tới trang điểm danh", async () => {
    const response = await proxy(
      request(ROUTES.root, { access: await token(3600, MEMBER_PAYLOAD) })
    );

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe(
      ROUTES.attendance
    );
  });

  it("vừa gia hạn phiên ở tên miền trần thì redirect vẫn mang cặp cookie mới", async () => {
    refreshRequest.mockResolvedValue(RENEWED);

    const response = await proxy(
      request(ROUTES.root, {
        access: await token(-10),
        refresh: await token(3600),
      })
    );

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe(
      ROUTES.attendance
    );
    expect(response.cookies.get(ACCESS_TOKEN_COOKIE)?.value).toBe(
      RENEWED.accessToken
    );
    expect(response.cookies.get(REFRESH_TOKEN_COOKIE)?.value).toBe(
      RENEWED.refreshToken
    );
  });

  it("đẩy về trang đăng nhập và xoá cookie hỏng khi cả hai token hết hạn", async () => {
    const response = await proxy(
      request(ROUTES.teamBuilder, {
        access: await token(-10),
        refresh: await token(-10),
      })
    );

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe(ROUTES.login);
    expect(location.searchParams.get("redirect")).toBe(ROUTES.teamBuilder);
    expect(response.cookies.get(ACCESS_TOKEN_COOKIE)?.value).toBe("");
    expect(response.cookies.get(REFRESH_TOKEN_COOKIE)?.value).toBe("");
    expect(refreshRequest).not.toHaveBeenCalled();
  });

  it("giữ cả phần sau dấu ? của link trong đích đến", async () => {
    const target = `${ROUTES.settings}?tab=guild`;

    const response = await proxy(request(target));

    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe(ROUTES.login);
    expect(location.searchParams.get("redirect")).toBe(target);
    // The query stays inside `redirect` and does not leak onto the login page's own.
    expect(location.searchParams.get("tab")).toBeNull();
  });

  it("gia hạn phiên không phải đăng nhập mới nên giữ bang đang chọn", async () => {
    refreshRequest.mockResolvedValue(RENEWED);
    const req = request(ROUTES.teamBuilder, {
      access: await token(-10),
      refresh: await token(3600),
    });
    req.cookies.set(ACTIVE_GUILD_COOKIE, "lon-ton");

    const response = await proxy(req);

    expect(response.cookies.get(ACTIVE_GUILD_COOKIE)).toBeUndefined();
    expect(req.cookies.get(ACTIVE_GUILD_COOKIE)?.value).toBe("lon-ton");
  });

  // The bare domain is where people are sent, so a session dying there sends them to the landing
  // page rather than to an empty login form - the landing page already carries a login button to
  // move on with.
  it("đưa tên miền trần về trang giới thiệu khi phiên đã chết", async () => {
    const response = await proxy(
      request(ROUTES.root, { access: await token(-10) })
    );

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe(
      ROUTES.landing
    );
  });

  describe("khi chữ ký không phải của mình", () => {
    it("nói ra thay vì im lặng như một phiên hết hạn", async () => {
      // AUTH_SECRET differs between the two apps: both access and refresh are verified with the web
      // app's secret, so both fail at once and the user is thrown back to login right after logging
      // in.
      const foreign = await signToken({ secret: "secret-cua-app-khac" });

      const response = await proxy(
        request(ROUTES.attendance, { access: foreign, refresh: foreign })
      );

      const location = new URL(response.headers.get("location") ?? "");
      expect(location.pathname).toBe(ROUTES.login);
      expect(location.searchParams.get("error")).toBe(
        WEB_AUTH_ERROR.sessionInvalid
      );
      expect(refreshRequest).not.toHaveBeenCalled();
    });

    it("phiên hết hạn bình thường thì không mang mã lỗi nào", async () => {
      // Not the bare domain: there a dead session goes to the landing page, and the question "is
      // there an error code on the login URL" would have nowhere left to be asked.
      const response = await proxy(
        request(ROUTES.teamBuilder, {
          access: await token(-10),
          refresh: await token(-10),
        })
      );

      const location = new URL(response.headers.get("location") ?? "");
      expect(location.searchParams.get("error")).toBeNull();
    });

    it("một chữ ký hợp lệ là đủ để không đổ cho cấu hình", async () => {
      // The access cookie is broken while the refresh one is signed with the right secret, and the
      // API refuses the refresh (it is down, or the holder was just removed from the guild). The
      // secret is plainly not the problem - do not send the user off to tell an admin.
      refreshRequest.mockRejectedValue(new Error("API sập"));

      const response = await proxy(
        request(ROUTES.attendance, {
          access: "khong-phai-jwt",
          refresh: await token(3600),
        })
      );

      const location = new URL(response.headers.get("location") ?? "");
      expect(location.searchParams.get("error")).toBeNull();
    });

    it("cookie rỗng không phải là token ai đó đã ký", async () => {
      // The cookie slot is present but empty: no signature is wrong here, so do not blame the
      // configuration.
      const req = request(ROUTES.attendance);
      req.cookies.set(ACCESS_TOKEN_COOKIE, "");
      req.cookies.set(REFRESH_TOKEN_COOKIE, "");

      const response = await proxy(req);

      const location = new URL(response.headers.get("location") ?? "");
      expect(location.searchParams.get("error")).toBeNull();
    });
  });

  describe("khi người đã đăng nhập mở trang đăng nhập", () => {
    /**
     * Run the proxy for the login page with a valid session.
     * @param redirect - The `redirect` query value, omitted when undefined
     * @returns The URL the proxy sends the visitor to
     */
    async function onwardUrl(redirect?: string): Promise<URL> {
      const path =
        redirect === undefined
          ? ROUTES.login
          : `${ROUTES.login}?redirect=${encodeURIComponent(redirect)}`;
      const response = await proxy(request(path, { access: await token(3600) }));

      expect(response.status).toBe(307);
      return new URL(response.headers.get("location") ?? "");
    }

    it("đưa thẳng tới nơi người ta định tới", async () => {
      expect((await onwardUrl(ROUTES.attendanceHistory)).pathname).toBe(
        ROUTES.attendanceHistory
      );
    });

    // `safeRedirect` falls back to `/`, which the proxy then sends on to the attendance page.
    it("không nói đi đâu thì về tên miền trần", async () => {
      expect((await onwardUrl()).pathname).toBe(ROUTES.root);
    });

    // `redirect` is a URL parameter, and anyone in Discord can repost that button. A browser reads a
    // backslash exactly as a slash, so `/\host` leaves the domain just as `//host` does. The host is
    // asserted, not the path: every one of these resolves to the path `/` on the attacker's host.
    it.each(["//evil.example", "/\\evil.example", "https://evil.example"])(
      "không đá người ta ra khỏi tên miền của mình (%s)",
      async (redirect) => {
        const url = await onwardUrl(redirect);

        expect(url.host).toBe("guild.test");
        expect(url.pathname).toBe(ROUTES.root);
      }
    );

    it("vừa gia hạn phiên thì redirect vẫn mang cặp cookie mới", async () => {
      refreshRequest.mockResolvedValue(RENEWED);

      const response = await proxy(
        request(ROUTES.login, {
          access: await token(-10),
          refresh: await token(3600),
        })
      );

      expect(response.status).toBe(307);
      expect(response.cookies.get(ACCESS_TOKEN_COOKIE)?.value).toBe(
        RENEWED.accessToken
      );
      expect(response.cookies.get(REFRESH_TOKEN_COOKIE)?.value).toBe(
        RENEWED.refreshToken
      );
      // Copying only name and value would leave the session readable by scripts and expiring with
      // the tab.
      const access = response.cookies.get(ACCESS_TOKEN_COOKIE);
      expect(access?.httpOnly).toBe(true);
      expect(access?.maxAge).toBe(ACCESS_TOKEN_MAX_AGE);
    });

    it("vẫn cho callback OAuth chạy", async () => {
      const response = await proxy(
        request(ROUTES.loginCallback, { access: await token(3600) })
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("location")).toBeNull();
    });
  });

  it("vẫn cho khách vào trang đăng nhập", async () => {
    const response = await proxy(request(ROUTES.login));

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  describe("khi thiếu AUTH_SECRET", () => {
    beforeEach(() => {
      delete process.env.AUTH_SECRET;
    });

    it("không ném, chỉ đá về trang đăng nhập", async () => {
      const response = await proxy(
        request(ROUTES.attendance, { access: await token(3600) })
      );

      expect(response.status).toBe(307);
      expect(new URL(response.headers.get("location") ?? "").pathname).toBe(
        ROUTES.login
      );
    });

    it("chặn route quản trị", async () => {
      const response = await proxy(
        request(ROUTES.settings, { access: await token(3600) })
      );

      expect(response.status).toBe(307);
    });

    it("cũng là lỗi cấu hình, nên cũng nói ra", async () => {
      const response = await proxy(
        request(ROUTES.attendance, { access: await token(3600) })
      );

      const location = new URL(response.headers.get("location") ?? "");
      expect(location.searchParams.get("error")).toBe(
        WEB_AUTH_ERROR.sessionInvalid
      );
    });
  });
});

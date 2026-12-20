import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getSession = vi.fn();

vi.mock("@/features/auth/server", () => ({ getSession: () => getSession() }));
vi.mock("@/features/landing", () => ({ LandingScreen: () => null }));

const LandingPage = (await import("../trang-chu/page")).default;

beforeEach(() => {
  getSession.mockResolvedValue(null);
});

describe("Trang chủ", () => {
  it("chưa đăng nhập vẫn dựng trang", async () => {
    const element = (await LandingPage()) as { props: { isSignedIn: boolean } };

    expect(element.props.isSignedIn).toBe(false);
  });

  it("đã đăng nhập thì báo cho màn hình", async () => {
    getSession.mockResolvedValue({ user: { id: "u1" } });

    const element = (await LandingPage()) as { props: { isSignedIn: boolean } };

    expect(element.props.isSignedIn).toBe(true);
  });
});

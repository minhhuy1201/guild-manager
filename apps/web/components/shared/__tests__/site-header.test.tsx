// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Capability, GuildRole } from "@guild/shared/enums";

import { ROUTES } from "@/config/routes";

vi.mock("server-only", () => ({}));

// Signed in the header renders the nav and the user menu, both of which read the router. Nothing in
// these tests navigates.
vi.mock("next/navigation", () => ({
  usePathname: () => ROUTES.attendance,
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const getSession = vi.fn();
const fetchMe = vi.fn();

// The real `getActor` and `getMe` run over these two reads, as they do in the app.
vi.mock("@/features/auth/api/session", () => ({
  getSession: () => getSession(),
}));
vi.mock("@/features/auth/api/me", () => ({ fetchMe: () => fetchMe() }));

// The picker's mutation needs a QueryClientProvider; the header tests only read what it renders.
vi.mock("@/features/guilds/hooks/use-switch-guild", () => ({
  useSwitchGuild: () => ({ switchGuild: vi.fn(), isSwitching: false }),
}));

// Link's `transitionTypes` never reaches the DOM, so the stub exposes it for the tests to read.
vi.mock("next/link", () => ({
  default: ({
    transitionTypes,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    transitionTypes?: string[];
  }) => (
    <a {...rest} data-transition-types={transitionTypes?.join(" ")}>
      {children}
    </a>
  ),
}));

import { SiteHeader } from "../site-header";

afterEach(cleanup);
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
// jsdom has no ResizeObserver, which the nav uses to re-measure its sliding bar.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
);

const GIANG_HO = { id: "giang-ho", name: "Mèo Mập Giang Hồ", isLinked: true };
const LON_TON = { id: "lon-ton", name: "Mèo Mập Lon Ton", isLinked: true };

/** `/auth/me` for a Member: the header reads it for every signed-in user. */
const MEMBER_ME = {
  ok: true,
  data: {
    role: GuildRole.MEMBER,
    capabilities: [],
    grantedCommands: [],
    character: null,
    homeGuild: GIANG_HO,
    activeGuild: GIANG_HO,
    guilds: [],
  },
};

/**
 * `SiteHeader` is an async Server Component; awaiting it gives the element tree to render, which is
 * all these tests need - nothing here is interactive.
 */
async function renderHeader() {
  // The Admin's picker watches the Guild cookie through TanStack Query, as under `Providers`.
  render(
    <QueryClientProvider client={new QueryClient()}>
      {await SiteHeader()}
    </QueryClientProvider>
  );
}

describe("SiteHeader - khách chưa đăng nhập", () => {
  it("bấm được tên Liên đoàn để về trang giới thiệu", async () => {
    getSession.mockResolvedValue(null);

    await renderHeader();

    expect(
      screen
        .getByRole("link", { name: /Liên đoàn Mèo Mập/ })
        .getAttribute("href")
    ).toBe(ROUTES.landing);
  });

  it("thấy nút đăng nhập", async () => {
    getSession.mockResolvedValue(null);

    await renderHeader();

    expect(
      screen.getByRole("button", { name: "Đăng nhập" }).getAttribute("href")
    ).toBe(ROUTES.login);
  });
});

describe("SiteHeader - theme", () => {
  // The header is an ink-navy band framing the page in both themes: it scopes the dark tokens to
  // itself rather than following the page.
  it("header luôn mang theme tối, kể cả khi trang đang ở theme sáng", async () => {
    getSession.mockResolvedValue(null);

    await renderHeader();

    expect(screen.getByRole("banner").classList.contains("dark")).toBe(true);
  });

  it("khách chưa đăng nhập có công tắc chế độ tối", async () => {
    getSession.mockResolvedValue(null);

    await renderHeader();

    expect(screen.getByRole("switch", { name: "Chế độ tối" })).toBeTruthy();
  });

  it("đã đăng nhập vẫn có công tắc ngay cạnh tên bang, không nằm trong menu tài khoản", async () => {
    getSession.mockResolvedValue({ discordId: "1", role: GuildRole.MEMBER });
    fetchMe.mockResolvedValue(MEMBER_ME);

    await renderHeader();

    const brand = screen.getByRole("link", { name: /Mèo Mập Giang Hồ/ });
    // A Member's brand is a plain link: no dropdown.
    expect(screen.queryByRole("button", { name: /Chọn bang/ })).toBeNull();
    const toggle = screen.getByRole("switch", { name: "Chế độ tối" });
    expect(brand.nextElementSibling).toBe(toggle);
  });
});

describe("SiteHeader - đã đăng nhập", () => {
  it("tên bang dẫn về trang giới thiệu và không còn nút đăng nhập", async () => {
    getSession.mockResolvedValue({
      discordId: "1",
      role: GuildRole.MEMBER,
    });
    fetchMe.mockResolvedValue(MEMBER_ME);

    await renderHeader();

    expect(
      screen
        .getByRole("link", { name: /Mèo Mập Giang Hồ/ })
        .getAttribute("href")
    ).toBe(ROUTES.landing);
    expect(screen.queryByRole("button", { name: "Đăng nhập" })).toBeNull();
  });
});

describe("SiteHeader - chọn bang", () => {
  it("Member của Lon Ton thấy tên bang mình, không có dropdown", async () => {
    getSession.mockResolvedValue({ discordId: "1", role: GuildRole.MEMBER });
    fetchMe.mockResolvedValue({
      ...MEMBER_ME,
      data: { ...MEMBER_ME.data, homeGuild: LON_TON, activeGuild: LON_TON },
    });

    await renderHeader();

    expect(
      screen.getByRole("link", { name: /Mèo Mập Lon Ton/ }).getAttribute("href")
    ).toBe(ROUTES.landing);
    expect(screen.queryByRole("button", { name: /Chọn bang/ })).toBeNull();
  });

  it("Member không nghe tin chuyển bang của tab khác, nên không thấy hộp thoại", async () => {
    getSession.mockResolvedValue({ discordId: "1", role: GuildRole.MEMBER });
    fetchMe.mockResolvedValue(MEMBER_ME);
    await renderHeader();
    const otherTab = new BroadcastChannel("active-guild");

    await act(async () => {
      otherTab.postMessage(LON_TON.id);
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    otherTab.close();

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Admin thấy dropdown mang tên bang đang chọn, liệt kê hai bang và Trang chủ", async () => {
    getSession.mockResolvedValue({ discordId: "1", role: GuildRole.ADMIN });
    fetchMe.mockResolvedValue({
      ok: true,
      data: {
        ...MEMBER_ME.data,
        role: GuildRole.ADMIN,
        homeGuild: GIANG_HO,
        activeGuild: LON_TON,
        guilds: [GIANG_HO, LON_TON],
      },
    });

    await renderHeader();
    const trigger = screen.getByRole("button", {
      name: "Chọn bang, đang quản lý Mèo Mập Lon Ton",
    });
    await act(async () => {
      fireEvent.click(trigger);
    });

    expect(
      screen
        .getAllByRole("menuitemradio")
        .map((item) => [item.textContent, item.getAttribute("aria-checked")])
    ).toEqual([
      ["Mèo Mập Giang Hồ", "false"],
      ["Mèo Mập Lon Ton", "true"],
    ]);
    expect(
      screen.getByRole("menuitem", { name: "Trang chủ" }).getAttribute("href")
    ).toBe(ROUTES.landing);
  });
});

describe("SiteHeader - phiên đã đăng nhập", () => {
  it.each([
    ["đọc được tài khoản", MEMBER_ME],
    ["backend từ chối tài khoản", { ok: false, message: "Hết phiên", statusCode: 401 }],
  ])("vẫn vẽ nav khi %s", async (_name, meResult) => {
    getSession.mockResolvedValue({ discordId: "1", role: GuildRole.MEMBER });
    fetchMe.mockResolvedValue(meResult);

    await renderHeader();

    expect(screen.getByRole("banner")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Đăng nhập" })).toBeNull();
  });
});

describe("SiteHeader - chuyển trang", () => {
  it("tên bang mang kiểu page-nav", async () => {
    getSession.mockResolvedValue(null);

    await renderHeader();

    expect(
      screen
        .getByRole("link", { name: /Liên đoàn Mèo Mập/ })
        .getAttribute("data-transition-types")
    ).toBe("page-nav");
  });

  it("header và tab bar có tên view-transition riêng để không bị main phủ lên", async () => {
    getSession.mockResolvedValue({ role: GuildRole.ADMIN, discordId: "1" });
    fetchMe.mockResolvedValue({ ok: false, message: "x", statusCode: 500 });

    const { container } = render(await SiteHeader());

    expect(
      container.querySelector("header")?.style.viewTransitionName
    ).toBe("site-header");
    expect(
      container.querySelector<HTMLElement>('[data-slot="mobile-tab-bar"]')
        ?.style.viewTransitionName
    ).toBe("mobile-tab-bar");
  });
});

describe("SiteHeader - nav theo Capability", () => {
  /**
   * Sign in as a Manager holding the given Capabilities.
   * @param capabilities - Grants the `/auth/me` read returns
   */
  function signInAsManager(...capabilities: Capability[]) {
    getSession.mockResolvedValue({ discordId: "1", role: GuildRole.MANAGER });
    fetchMe.mockResolvedValue({
      ok: true,
      data: {
        role: GuildRole.MANAGER,
        capabilities,
        grantedCommands: [],
        character: null,
      },
    });
  }

  /**
   * The names of the nav links in the header (the phone tab bar repeats the same entries).
   * @returns Link names inside the header nav
   */
  function navLinkNames(): string[] {
    const nav = screen.getAllByRole("navigation", { name: "Điều hướng chính" })[0];

    return Array.from(nav.querySelectorAll("a")).map(
      (link) => link.getAttribute("aria-label") ?? link.textContent ?? ""
    );
  }

  /**
   * The entries of the header's "Quản lý" menu, opened for the read.
   * @returns The entry names
   */
  async function manageNames(): Promise<string[]> {
    const nav = screen.getAllByRole("navigation", { name: "Điều hướng chính" })[0];
    const trigger = nav.querySelector("button");
    if (!trigger) return [];

    await act(async () => {
      fireEvent.click(trigger);
    });

    return screen.getAllByRole("menuitem").map((item) => item.textContent ?? "");
  }

  it("Manager chưa có Grant nào thấy nav y hệt Member: Điểm danh, và Chiến thuật, POV trong menu", async () => {
    signInAsManager();

    await renderHeader();

    expect(navLinkNames()).toEqual(["Điểm danh"]);
    expect(await manageNames()).toEqual(["Chiến thuật", "POV"]);
  });

  it("Manager có Xếp team thấy Xếp team thành link của header, không có Thiết lập", async () => {
    signInAsManager(Capability.TEAM_BUILDER);

    await renderHeader();

    expect(navLinkNames()).toEqual(["Điểm danh", "Xếp team"]);
    expect(await manageNames()).toEqual(["Chiến thuật", "POV"]);
  });

  it.each([Capability.SCHEDULE, Capability.MEMBERS, Capability.ATTENDANCE])(
    "Manager có %s thì header có link Thiết lập",
    async (capability) => {
      signInAsManager(capability);

      await renderHeader();

      expect(navLinkNames()).toEqual(["Điểm danh", "Thiết lập"]);
    }
  );

  it("Capability Đua mèo thêm mục Đua mèo vào menu, không mở Thiết lập", async () => {
    signInAsManager(Capability.CAT_RACE, Capability.TACTICS);

    await renderHeader();

    expect(navLinkNames()).toEqual(["Điểm danh"]);
    expect(await manageNames()).toEqual(["Chiến thuật", "POV", "Đua mèo"]);
  });

  it("khi /auth/me lỗi, Manager không có mục nào thêm", async () => {
    getSession.mockResolvedValue({ discordId: "1", role: GuildRole.MANAGER });
    fetchMe.mockResolvedValue({ ok: false, message: "x", statusCode: 500 });

    await renderHeader();

    expect(navLinkNames()).toEqual(["Điểm danh"]);
  });

  it("token Admin cũ mà /auth/me báo giờ là Member thì không thấy mục quản trị nào", async () => {
    getSession.mockResolvedValue({ discordId: "1", role: GuildRole.ADMIN });
    fetchMe.mockResolvedValue({
      ok: true,
      data: {
        role: GuildRole.MEMBER,
        capabilities: [],
        grantedCommands: [],
        character: null,
      },
    });

    await renderHeader();

    expect(navLinkNames()).toEqual(["Điểm danh"]);
  });

  it("token Admin mà /auth/me lỗi thì nav chỉ còn như Member", async () => {
    getSession.mockResolvedValue({ discordId: "1", role: GuildRole.ADMIN });
    fetchMe.mockResolvedValue({ ok: false, message: "x", statusCode: 500 });

    await renderHeader();

    expect(navLinkNames()).toEqual(["Điểm danh"]);
  });

  it("token Member cũ mà /auth/me báo giờ là Quản lý có Xếp team thì thấy mục này ngay", async () => {
    getSession.mockResolvedValue({ discordId: "1", role: GuildRole.MEMBER });
    fetchMe.mockResolvedValue({
      ok: true,
      data: {
        role: GuildRole.MANAGER,
        capabilities: [Capability.TEAM_BUILDER],
        grantedCommands: [],
        character: null,
      },
    });

    await renderHeader();

    expect(navLinkNames()).toContain("Xếp team");
  });
});

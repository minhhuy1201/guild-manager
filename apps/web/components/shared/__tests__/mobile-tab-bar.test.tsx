// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Capability, GuildRole } from "@guild/shared/enums";
import type { Actor } from "@guild/shared/lib";

import { ROUTES } from "@/config/routes";

const MEMBER: Actor = { role: GuildRole.MEMBER };
const ADMIN: Actor = { role: GuildRole.ADMIN };

let pathname: string = ROUTES.attendance;

vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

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

import { MobileTabBar } from "../mobile-tab-bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

afterEach(cleanup);

beforeEach(() => {
  pathname = ROUTES.attendance;
});

const ACCOUNT = <button type="button">Tôi</button>;

/**
 * Render the bar.
 * @param actor - The viewer
 * @returns The render result
 */
function renderBar(actor: Actor) {
  return render(<MobileTabBar actor={actor} account={ACCOUNT} />);
}

/**
 * The visible names of every slot, in order.
 * @returns The slot labels
 */
function slotLabels(): string[] {
  return [
    ...document.querySelectorAll('[data-slot="mobile-tab-bar"] li > *'),
  ].map((slot) => slot.textContent ?? "");
}

describe("MobileTabBar", () => {
  it("member thấy Điểm danh, POV và Tôi - không có Quản lý", () => {
    renderBar(MEMBER);

    expect(slotLabels()).toEqual(["Điểm danh", "POV", "Tôi"]);
  });

  it("người có trang quản lý dùng được trên điện thoại thấy đủ bốn ô", () => {
    renderBar(ADMIN);

    expect(slotLabels()).toEqual(["Điểm danh", "POV", "Quản lý", "Tôi"]);
  });

  // The team builder needs a wide screen, so alone it leaves nothing to open on a phone.
  it("chỉ có Xếp team (chỉ dành cho màn rộng) thì ẩn hẳn ô Quản lý", () => {
    renderBar({
      role: GuildRole.MANAGER,
      capabilities: [Capability.TEAM_BUILDER],
    });

    expect(slotLabels()).toEqual(["Điểm danh", "POV", "Tôi"]);
  });

  it("Chiến thuật dành cho màn rộng nên không có trên điện thoại", () => {
    renderBar(ADMIN);

    expect(screen.queryByRole("link", { name: "Chiến thuật" })).toBeNull();
  });

  it("mục đang mở được đánh dấu là trang hiện tại, Lịch sử tính là Điểm danh", () => {
    pathname = ROUTES.attendanceHistory;

    renderBar(MEMBER);

    expect(
      screen.getByRole("link", { name: "Điểm danh" }).getAttribute("aria-current")
    ).toBe("page");
    expect(
      screen.getByRole("link", { name: "POV" }).getAttribute("aria-current")
    ).toBeNull();
  });

  // globals.css only reserves bottom room for the page when this bar is present, and it finds the
  // bar through this attribute.
  it("mang data-slot mà globals.css dựa vào để chừa khoảng đáy", () => {
    const { container } = renderBar(MEMBER);

    expect(container.querySelector('[data-slot="mobile-tab-bar"]')).not.toBeNull();
  });

  // The bar is an ink-navy band framing the page in both themes: it scopes the dark tokens to itself.
  it("luôn mang theme tối, kể cả khi trang đang ở theme sáng", () => {
    const { container } = renderBar(MEMBER);

    expect(
      container.querySelector('[data-slot="mobile-tab-bar"]')?.classList.contains("dark")
    ).toBe(true);
  });

  it("mọi tab là link mang kiểu page-nav", () => {
    renderBar(MEMBER);

    for (const link of screen.getAllByRole("link")) {
      expect(link.getAttribute("data-transition-types")).toBe("page-nav");
    }
  });
});

describe("MobileTabBar - ô Quản lý", () => {
  /** Open the sheet from the "Quản lý" slot. */
  async function openSheet() {
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Quản lý" }));
    });
  }

  it("bấm mở danh sách chỉ với trang dùng được trên điện thoại", async () => {
    renderBar(ADMIN);

    await openSheet();

    const dialog = screen.getByRole("dialog");
    const hrefs = [...dialog.querySelectorAll("a")].map((a) =>
      a.getAttribute("href")
    );
    expect(hrefs).toEqual([ROUTES.catRace, ROUTES.settings, ROUTES.auditLog]);
  });

  it("đang ở một trang quản lý thì ô Quản lý sáng lên", () => {
    pathname = ROUTES.settings;

    renderBar(ADMIN);

    expect(
      screen.getByRole("button", { name: "Quản lý" }).className
    ).toContain("text-foreground");
  });

  it("chọn một trang thì đóng danh sách", async () => {
    renderBar(ADMIN);
    await openSheet();

    await act(async () => {
      fireEvent.click(screen.getByRole("link", { name: "Thiết lập" }));
    });

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

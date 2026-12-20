// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Capability, GuildRole } from "@guild/shared/enums";
import type { Actor } from "@guild/shared/lib";

import { ROUTES } from "@/config/routes";

let pathname: string = ROUTES.attendance;

vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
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

import { ManageMenu } from "../manage-menu";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
// Base UI positions the popup through floating-ui, which watches the anchor with a ResizeObserver.
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

afterEach(cleanup);

/**
 * Render the menu and open it.
 * @param actor - The viewer
 * @returns The names of the entries listed
 */
async function openMenu(actor: Actor): Promise<string[]> {
  render(<ManageMenu actor={actor} />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /Quản lý/ }));
  });

  return screen.getAllByRole("menuitem").map((item) => item.textContent ?? "");
}

describe("ManageMenu - menu Quản lý của header", () => {
  it("Admin thấy Xếp team, Đua mèo, Thiết lập, Nhật ký", async () => {
    expect(await openMenu({ role: GuildRole.ADMIN })).toEqual([
      "Xếp team",
      "Đua mèo",
      "Thiết lập",
      "Nhật ký",
    ]);
  });

  it("Đua mèo ở trong menu này, theo Capability Đua mèo", async () => {
    expect(
      await openMenu({
        role: GuildRole.MANAGER,
        capabilities: [Capability.CAT_RACE],
      })
    ).toEqual(["Đua mèo"]);
  });

  it("Đương Gia mở được Thiết lập", async () => {
    expect(await openMenu({ role: GuildRole.GUILD_LEADER })).toContain(
      "Thiết lập"
    );
  });

  it("mỗi mục là một link tới đúng trang", async () => {
    await openMenu({ role: GuildRole.ADMIN });

    expect(
      screen.getAllByRole("menuitem").map((item) => item.getAttribute("href"))
    ).toEqual([
      ROUTES.teamBuilder,
      ROUTES.catRace,
      ROUTES.settings,
      ROUTES.auditLog,
    ]);
  });

  it("không có mục nào thì ẩn hẳn cả menu", () => {
    const { container } = render(
      <ManageMenu
        actor={{ role: GuildRole.MANAGER, capabilities: [Capability.TACTICS] }}
      />
    );

    expect(container.innerHTML).toBe("");
  });

  it("Member không thấy menu", () => {
    const { container } = render(
      <ManageMenu actor={{ role: GuildRole.MEMBER }} />
    );

    expect(container.innerHTML).toBe("");
  });

  it("đang ở một trang quản lý (kể cả trang con) thì nút Quản lý sáng lên", () => {
    pathname = `${ROUTES.catRace}/abc`;
    render(<ManageMenu actor={{ role: GuildRole.ADMIN }} />);

    expect(
      screen.getByRole("button", { name: /Quản lý/ }).className
    ).toContain("text-foreground");
    pathname = ROUTES.attendance;
  });
});

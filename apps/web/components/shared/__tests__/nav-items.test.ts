import { describe, expect, it } from "vitest";
import { Capability, GuildRole } from "@guild/shared/enums";
import type { Actor } from "@guild/shared/lib";

import { ROUTES } from "@/config/routes";

import {
  headerBarItemsFor,
  headerMenuItemsFor,
  isNavItemActive,
  manageItemsFor,
  NAV_ITEMS,
  navItemsFor,
} from "../nav-items";

const OPEN = [ROUTES.attendance, ROUTES.tactics, ROUTES.pov];

/**
 * A Manager holding the given Capabilities.
 * @param capabilities - Grants of the Manager
 * @returns The actor
 */
function manager(...capabilities: Capability[]): Actor {
  return { role: GuildRole.MANAGER, capabilities };
}

/**
 * The management pages a viewer is offered.
 * @param actor - The viewer
 * @returns The hrefs, in display order
 */
function manageHrefs(actor: Actor): string[] {
  return manageItemsFor(actor).map((item) => item.href);
}

describe("navItemsFor", () => {
  it("ba mục chính mở cho mọi vai, Lịch sử không còn là mục riêng", () => {
    for (const role of Object.values(GuildRole)) {
      expect(navItemsFor({ role }).map((item) => item.href)).toEqual(OPEN);
    }
  });

  it("Manager có Grant cũng chỉ thấy ba mục chính", () => {
    expect(
      navItemsFor(manager(...Object.values(Capability))).map((i) => i.href)
    ).toEqual(OPEN);
  });
});

describe("manageItemsFor", () => {
  it("Member và Manager chưa có Grant không có mục nào, nên menu ẩn hẳn", () => {
    expect(manageHrefs({ role: GuildRole.MEMBER })).toEqual([]);
    expect(manageHrefs(manager())).toEqual([]);
  });

  it("Admin thấy đủ bốn trang theo thứ tự, Nhật ký cuối", () => {
    expect(manageHrefs({ role: GuildRole.ADMIN })).toEqual([
      ROUTES.teamBuilder,
      ROUTES.catRace,
      ROUTES.settings,
      ROUTES.auditLog,
    ]);
  });

  it("Nhật ký chỉ dành cho Admin và Đương Gia, Manager có đủ Grant cũng không thấy", () => {
    expect(manageHrefs({ role: GuildRole.GUILD_LEADER })).toContain(ROUTES.auditLog);
    expect(manageHrefs(manager(...Object.values(Capability)))).not.toContain(
      ROUTES.auditLog
    );
    expect(manageHrefs({ role: GuildRole.MEMBER })).not.toContain(ROUTES.auditLog);
  });

  it("Đương Gia thấy đủ như Admin, kể cả Thiết lập", () => {
    expect(manageHrefs({ role: GuildRole.GUILD_LEADER })).toEqual(
      manageHrefs({ role: GuildRole.ADMIN })
    );
  });

  it("mỗi mục chỉ hiện với Capability tương ứng", () => {
    expect(manageHrefs(manager(Capability.TEAM_BUILDER))).toEqual([
      ROUTES.teamBuilder,
    ]);
    expect(manageHrefs(manager(Capability.CAT_RACE))).toEqual([ROUTES.catRace]);
    expect(manageHrefs(manager(Capability.SCHEDULE))).toEqual([ROUTES.settings]);
  });

  it.each([Capability.SCHEDULE, Capability.MEMBERS, Capability.ATTENDANCE])(
    "%s một mình đủ để hiện Thiết lập",
    (capability) => {
      expect(manageHrefs(manager(capability))).toContain(ROUTES.settings);
    }
  );

  it("Tactics không mở trang quản lý nào", () => {
    expect(manageHrefs(manager(Capability.TACTICS))).toEqual([]);
  });

  it("Xếp team chỉ dành cho màn rộng", () => {
    const desktopOnly = manageItemsFor({ role: GuildRole.ADMIN })
      .filter((item) => item.desktopOnly)
      .map((item) => item.href);

    expect(desktopOnly).toEqual([ROUTES.teamBuilder]);
  });
});

/**
 * The header's links and menu entries a viewer is offered.
 * @param actor - The viewer
 * @returns The hrefs of the links, then of the menu entries, in display order
 */
function headerHrefs(actor: Actor): { bar: string[]; menu: string[] } {
  return {
    bar: headerBarItemsFor(actor).map((item) => item.href),
    menu: headerMenuItemsFor(actor).map((item) => item.href),
  };
}

describe("header: link và menu Quản lý", () => {
  it("Admin: Điểm danh, Xếp team, Thiết lập là link; còn lại trong menu theo thứ tự", () => {
    expect(headerHrefs({ role: GuildRole.ADMIN })).toEqual({
      bar: [ROUTES.attendance, ROUTES.teamBuilder, ROUTES.settings],
      menu: [ROUTES.tactics, ROUTES.pov, ROUTES.catRace, ROUTES.auditLog],
    });
  });

  it("Member chỉ có link Điểm danh, menu giữ Chiến thuật và POV", () => {
    expect(headerHrefs({ role: GuildRole.MEMBER })).toEqual({
      bar: [ROUTES.attendance],
      menu: [ROUTES.tactics, ROUTES.pov],
    });
  });

  it("mỗi trang chỉ ở một chỗ, link hay menu", () => {
    const { bar, menu } = headerHrefs({ role: GuildRole.ADMIN });

    expect(bar.filter((href) => menu.includes(href))).toEqual([]);
  });

  it("Capability chỉ thêm đúng mục của nó, vào link hoặc vào menu", () => {
    expect(headerHrefs(manager(Capability.TEAM_BUILDER))).toEqual({
      bar: [ROUTES.attendance, ROUTES.teamBuilder],
      menu: [ROUTES.tactics, ROUTES.pov],
    });
    expect(headerHrefs(manager(Capability.CAT_RACE))).toEqual({
      bar: [ROUTES.attendance],
      menu: [ROUTES.tactics, ROUTES.pov, ROUTES.catRace],
    });
  });
});

describe("isNavItemActive", () => {
  const [attendance] = NAV_ITEMS;

  it("Điểm danh vẫn là trang hiện tại khi đang ở tab Lịch sử", () => {
    expect(isNavItemActive(attendance, ROUTES.attendance)).toBe(true);
    expect(isNavItemActive(attendance, ROUTES.attendanceHistory)).toBe(true);
    expect(isNavItemActive(attendance, ROUTES.pov)).toBe(false);
  });

  it("trang con của một mục vẫn tính là mục đó, tiền tố trùng chữ thì không", () => {
    const [catRace] = manageItemsFor({ role: GuildRole.ADMIN }).filter(
      (item) => item.href === ROUTES.catRace
    );

    expect(isNavItemActive(catRace, `${ROUTES.catRace}/abc`)).toBe(true);
    expect(isNavItemActive(catRace, `${ROUTES.catRace}-khac`)).toBe(false);
  });
});

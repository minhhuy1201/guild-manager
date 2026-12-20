import {
  Cat,
  ClipboardCheck,
  ScrollText,
  Settings,
  Swords,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react";

import { Capability, GuildRole } from "@guild/shared/enums";
import { can, type Actor } from "@guild/shared/lib";

import { ROUTES } from "@/config/routes";
import { SETTINGS_CAPABILITIES } from "@/config/settings-capabilities";

/** One page of the app's navigation. */
export interface NavItem {
  /** Route the entry leads to */
  href: string;
  /** Full name, shown in the header nav */
  label: string;
  /** Name that fits one slot of the phone's tab bar */
  shortLabel: string;
  /** Icon shown before the name */
  icon: LucideIcon;
  /**
   * Shown to a viewer holding any of these Capabilities, to everyone when empty - display alone; the
   * proxy, the page and the API do the real gating
   */
  capabilities: readonly Capability[];
  /** Left out of the phone - the page needs a wide screen (drag-and-drop, the map) */
  desktopOnly: boolean;
  /**
   * Shown to an Admin or a Guild Leader only, whatever Grants a Manager holds - the "Nhật ký" is no
   * Capability. Display alone, like `capabilities`: the page and the API refuse everyone else.
   */
  guildLeaderOnly?: boolean;
  /** Other routes the entry also counts as the current page for, besides `href` and what is under it */
  alsoActiveOn?: readonly string[];
}

/**
 * The pages open to everyone, in display order. The phone's tab bar shows those that are not
 * `desktopOnly`; the header nav regroups them with `MANAGE_ITEMS` (see `HEADER_BAR_HREFS`).
 * "Lịch sử điểm danh" is a tab of the attendance page, so the attendance entry stays current there.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  {
    href: ROUTES.attendance,
    label: "Điểm danh",
    shortLabel: "Điểm danh",
    icon: ClipboardCheck,
    capabilities: [],
    desktopOnly: false,
    alsoActiveOn: [ROUTES.attendanceHistory],
  },
  {
    href: ROUTES.tactics,
    label: "Chiến thuật",
    shortLabel: "Chiến thuật",
    icon: Swords,
    capabilities: [],
    desktopOnly: true,
  },
  {
    href: ROUTES.pov,
    label: "POV",
    shortLabel: "POV",
    icon: Video,
    capabilities: [],
    desktopOnly: false,
  },
];

/**
 * The management pages, in display order - each one only for a viewer holding a Capability that
 * opens it. They are the phone's "Quản lý" sheet; the header nav regroups them with `NAV_ITEMS`.
 */
export const MANAGE_ITEMS: readonly NavItem[] = [
  {
    href: ROUTES.teamBuilder,
    label: "Xếp team",
    shortLabel: "Xếp team",
    icon: Users,
    capabilities: [Capability.TEAM_BUILDER],
    desktopOnly: true,
  },
  {
    href: ROUTES.catRace,
    label: "Đua mèo",
    shortLabel: "Đua mèo",
    icon: Cat,
    capabilities: [Capability.CAT_RACE],
    desktopOnly: false,
  },
  {
    href: ROUTES.settings,
    label: "Thiết lập",
    shortLabel: "Thiết lập",
    icon: Settings,
    capabilities: SETTINGS_CAPABILITIES,
    desktopOnly: false,
  },
  {
    href: ROUTES.auditLog,
    label: "Nhật ký",
    shortLabel: "Nhật ký",
    icon: ScrollText,
    capabilities: [],
    guildLeaderOnly: true,
    desktopOnly: false,
  },
];

/**
 * The pages the header nav shows as links, in this order. Every other page a viewer may open sits
 * in its "Quản lý" menu, in the order of `ALL_ITEMS`.
 */
const HEADER_BAR_HREFS: readonly string[] = [
  ROUTES.attendance,
  ROUTES.teamBuilder,
  ROUTES.settings,
];

/** Every page, in the order the header's "Quản lý" menu lists those that are not header links. */
const ALL_ITEMS: readonly NavItem[] = [...NAV_ITEMS, ...MANAGE_ITEMS];

/**
 * Keep the entries a viewer may see.
 * @param items - Entries to filter
 * @param actor - The viewer's role and Grants
 * @returns The entries open to everyone plus those whose Capability the viewer holds
 */
function visibleTo(items: readonly NavItem[], actor: Actor): NavItem[] {
  return items.filter((item) => {
    if (item.guildLeaderOnly) return isGuildLeaderOrAdmin(actor);

    return (
      item.capabilities.length === 0 ||
      item.capabilities.some((capability) => can(actor, capability))
    );
  });
}

/**
 * Whether the viewer is an Admin or a Guild Leader.
 * @param actor - The viewer
 * @returns true for either role
 */
function isGuildLeaderOrAdmin(actor: Actor): boolean {
  return actor.role === GuildRole.ADMIN || actor.role === GuildRole.GUILD_LEADER;
}

/**
 * The phone's tab bar entries open to everyone, minus what the viewer may not see.
 * @param actor - The viewer's role and Grants
 * @returns The entries open to everyone plus those whose Capability the viewer holds
 */
export function navItemsFor(actor: Actor): NavItem[] {
  return visibleTo(NAV_ITEMS, actor);
}

/**
 * The management pages a viewer is shown on a phone.
 * @param actor - The viewer's role and Grants
 * @returns The management pages whose Capability the viewer holds
 */
export function manageItemsFor(actor: Actor): NavItem[] {
  return visibleTo(MANAGE_ITEMS, actor);
}

/**
 * The links of the header nav: attendance, team builder and settings, in that order, each only when
 * the viewer may open it.
 * @param actor - The viewer's role and Grants
 * @returns The links to show before the "Quản lý" menu
 */
export function headerBarItemsFor(actor: Actor): NavItem[] {
  const visible = visibleTo(ALL_ITEMS, actor);

  return HEADER_BAR_HREFS.flatMap((href) =>
    visible.filter((item) => item.href === href)
  );
}

/**
 * The entries of the header's "Quản lý" menu: every page the viewer may open that is not a header
 * link. Never empty, since the pages open to everyone are in it.
 * @param actor - The viewer's role and Grants
 * @returns The pages behind the menu, in display order
 */
export function headerMenuItemsFor(actor: Actor): NavItem[] {
  return visibleTo(ALL_ITEMS, actor).filter(
    (item) => !HEADER_BAR_HREFS.includes(item.href)
  );
}

/**
 * Whether an entry is the page being viewed: its own route, anything under it (an event's screen
 * under the cat race list), or a route it stands for.
 * @param item - The entry
 * @param pathname - The current path
 * @returns True when the entry should read as current
 */
export function isNavItemActive(item: NavItem, pathname: string): boolean {
  return (
    pathname === item.href ||
    pathname.startsWith(`${item.href}/`) ||
    (item.alsoActiveOn?.includes(pathname) ?? false)
  );
}

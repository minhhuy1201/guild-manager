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

/** One entry of the main navigation or of the "Quản lý" menu. */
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
 * The main navigation, in display order - open to everyone, shown in the header nav from `sm` up.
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
 * The pages the "Quản lý" menu lists, in display order - each one only for a viewer holding a
 * Capability that opens it.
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
 * The main navigation entries a viewer is shown.
 * @param actor - The viewer's role and Grants
 * @returns The entries open to everyone plus those whose Capability the viewer holds
 */
export function navItemsFor(actor: Actor): NavItem[] {
  return visibleTo(NAV_ITEMS, actor);
}

/**
 * The entries of the "Quản lý" menu a viewer is shown. Empty when the viewer may manage nothing,
 * which hides the menu altogether.
 * @param actor - The viewer's role and Grants
 * @returns The management pages whose Capability the viewer holds
 */
export function manageItemsFor(actor: Actor): NavItem[] {
  return visibleTo(MANAGE_ITEMS, actor);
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

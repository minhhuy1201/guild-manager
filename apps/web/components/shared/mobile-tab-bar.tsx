"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import type { ReactNode } from "react";

import type { Actor } from "@guild/shared/lib";

import { MobileManageTab } from "@/components/shared/mobile-manage-tab";
import {
  isNavItemActive,
  manageItemsFor,
  navItemsFor,
  type NavItem,
} from "@/components/shared/nav-items";
import {
  TAB_SLOT_ACTIVE_CLASS,
  TAB_SLOT_CLASS,
  TAB_SLOT_IDLE_CLASS,
} from "@/components/shared/tab-slot";
import { PAGE_NAV_TRANSITION } from "@/lib/page-transition";
import { cn } from "@/lib/utils";

/**
 * Keep the entries that fit a phone.
 * @param items - Entries a viewer may see
 * @returns The entries minus the desktop-only ones
 */
function onPhone(items: NavItem[]): NavItem[] {
  return items.filter((item) => !item.desktopOnly);
}

interface MobileTabBarProps {
  /** Role and Grants of the current user (determined on the server) */
  actor: Actor;
  /** The "Tôi" slot: the account menu, which owns its own trigger */
  account: ReactNode;
}

/**
 * The main navigation on a phone: a tab bar fixed to the bottom of the screen, below `sm` only.
 * Four slots at most: Điểm danh, POV, "Quản lý" (a sheet listing the management pages that work on a
 * phone, left out when the viewer has none) and "Tôi" (the account menu). Every slot carries its
 * short name under its icon, and the current page takes the header nav's marks:
 * full-strength text, a jade icon and a jade bar, on the top edge this time, and a faint jade wash.
 *
 * `data-slot` is what `globals.css` looks for to reserve the bar's height at the bottom of the page
 * (`--app-bottom-inset`), so no content - the save bars included - ends up under it. The bar must be
 * rendered outside the site header: the header's backdrop blur would otherwise become the containing
 * block of this `position: fixed` element.
 *
 * Like the header it always wears `.dark`, so the navigation reads as one ink band framing the page
 * in both themes.
 *
 * Entries flagged `desktopOnly` (the team builder, the tactic map) are left out: they need a wide
 * screen. The header nav still lists them from `sm` up, and their pages stay reachable by link.
 * @param props.actor - Whose entries to show
 * @param props.account - The account menu's trigger, the last slot
 * @returns The tab bar
 */
export function MobileTabBar({ actor, account }: MobileTabBarProps) {
  const pathname = usePathname();
  const manageItems = onPhone(manageItemsFor(actor));

  return (
    <nav
      data-slot="mobile-tab-bar"
      aria-label="Điều hướng chính"
      // Its own transition name keeps the bar out of the page snapshot, so the fading `main` never
      // paints over it (globals.css, "Page switch").
      style={{ viewTransitionName: "mobile-tab-bar" }}
      className="dark fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-card/80 text-foreground shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.5)] backdrop-blur-xl backdrop-saturate-150 pb-[env(safe-area-inset-bottom)] sm:hidden"
    >
      <ul className="flex h-16">
        {onPhone(navItemsFor(actor)).map((item) => {
          const isActive = isNavItemActive(item, pathname);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                transitionTypes={PAGE_NAV_TRANSITION}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  TAB_SLOT_CLASS,
                  isActive ? TAB_SLOT_ACTIVE_CLASS : TAB_SLOT_IDLE_CLASS
                )}
              >
                <item.icon className="size-5" aria-hidden />
                {item.shortLabel}
              </Link>
            </li>
          );
        })}
        {manageItems.length > 0 && (
          <li className="flex-1">
            <MobileManageTab items={manageItems} />
          </li>
        )}
        <li className="flex-1">{account}</li>
      </ul>
    </nav>
  );
}

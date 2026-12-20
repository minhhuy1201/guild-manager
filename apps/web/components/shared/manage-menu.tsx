"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, SlidersHorizontal } from "lucide-react";

import type { Actor } from "@guild/shared/lib";

import {
  isNavItemActive,
  manageItemsFor,
} from "@/components/shared/nav-items";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PAGE_NAV_TRANSITION } from "@/lib/page-transition";
import { cn } from "@/lib/utils";

interface ManageMenuProps {
  /** Role and Grants of the current user (determined on the server) */
  actor: Actor;
}

/**
 * The "Quản lý" menu in the header nav: one entry for every management page the viewer may open
 * (team builder, cat race, settings), so the row keeps to three links plus this one. Renders
 * nothing when the viewer may open none of them - a Member never sees a menu they cannot use.
 * The trigger reads as the current page while one of its entries is open.
 * @param props.actor - Whose entries to show
 * @returns The menu, or null when it would be empty
 */
export function ManageMenu({ actor }: ManageMenuProps) {
  const pathname = usePathname();
  const items = manageItemsFor(actor);

  if (items.length === 0) return null;

  const isActive = items.some((item) => isNavItemActive(item, pathname));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          buttonVariants({ variant: "ghost", size: "lg" }),
          "relative px-3 lg:px-5",
          // The shared sliding bar only follows links, so the trigger carries its own underline.
          "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-jade after:opacity-0",
          isActive
            ? "text-foreground after:opacity-100 [&_svg:first-child]:text-jade"
            : "text-muted-foreground"
        )}
      >
        <SlidersHorizontal />
        Quản lý
        <ChevronDown className="-mr-1 size-4 opacity-70" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        collisionAvoidance={{ align: "flip" }}
        className="w-auto min-w-48"
      >
        {items.map((item) => (
          <DropdownMenuItem
            key={item.href}
            render={
              <Link
                href={item.href}
                transitionTypes={PAGE_NAV_TRANSITION}
                aria-current={
                  isNavItemActive(item, pathname) ? "page" : undefined
                }
              />
            }
          >
            <item.icon />
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

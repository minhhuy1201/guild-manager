"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";

import {
  isNavItemActive,
  type NavItem,
} from "@/components/shared/nav-items";
import {
  TAB_SLOT_ACTIVE_CLASS,
  TAB_SLOT_CLASS,
  TAB_SLOT_IDLE_CLASS,
} from "@/components/shared/tab-slot";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { PAGE_NAV_TRANSITION } from "@/lib/page-transition";
import { cn } from "@/lib/utils";

interface MobileManageTabProps {
  /** The management pages that work on a phone and that the viewer may open - never empty */
  items: readonly NavItem[];
}

/**
 * The "Quản lý" slot of the phone's tab bar. Tapping it lifts a sheet from the bottom of the screen
 * listing the management pages; a link closes the sheet as it navigates. Reads as the current tab
 * while one of the listed pages is open.
 * @param props.items - Pages to list
 * @returns The tab slot and its sheet
 */
export function MobileManageTab({ items }: MobileManageTabProps) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const isActive = items.some((item) => isNavItemActive(item, pathname));

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger
        className={cn(
          TAB_SLOT_CLASS,
          isActive ? TAB_SLOT_ACTIVE_CLASS : TAB_SLOT_IDLE_CLASS
        )}
      >
        <SlidersHorizontal className="size-5" aria-hidden />
        Quản lý
      </DialogTrigger>
      {/* Bottom sheet from the dialog primitive: pinned to the bottom edge, rounded on top only,
          and rising by transform alone. Padded for the home indicator on notched phones. */}
      <DialogContent
        showCloseButton={false}
        className="top-auto bottom-0 left-0 max-w-none translate-x-0 translate-y-0 gap-2 rounded-b-none p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] data-open:slide-in-from-bottom-8 data-open:zoom-in-100 data-closed:slide-out-to-bottom-8 data-closed:zoom-out-100 sm:max-w-none"
      >
        <DialogTitle className="px-2 pt-1">Quản lý</DialogTitle>
        <DialogDescription className="sr-only">
          Các trang quản lý bạn được mở
        </DialogDescription>
        <ul className="flex flex-col">
          {items.map((item) => {
            const isCurrent = isNavItemActive(item, pathname);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  transitionTypes={PAGE_NAV_TRANSITION}
                  aria-current={isCurrent ? "page" : undefined}
                  onClick={() => setIsOpen(false)}
                  className={cn(
                    "flex min-h-12 items-center gap-3 rounded-inner px-3 text-base font-medium outline-none",
                    "transition-colors duration-[var(--duration-fast)] hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50",
                    isCurrent ? "text-foreground [&_svg]:text-jade" : "text-muted-foreground"
                  )}
                >
                  <item.icon className="size-5" aria-hidden />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import Link from "next/link";

import { tabsListVariants } from "@/components/ui/tabs";
import { ROUTES } from "@/config/routes";
import { PAGE_NAV_TRANSITION } from "@/lib/page-transition";
import { cn } from "@/lib/utils";

/** The two tabs of the attendance page, each its own route. */
const TABS = [
  { key: "week", label: "Tuần này", href: ROUTES.attendance },
  { key: "history", label: "Lịch sử", href: ROUTES.attendanceHistory },
] as const;

type AttendanceTabKey = (typeof TABS)[number]["key"];

interface AttendanceTabsProps {
  /** The tab of the page being shown */
  active: AttendanceTabKey;
}

/**
 * The tab strip shared by the attendance page and its history: two routes that read as two tabs of
 * one page. Plain links - each tab is a real address, so the history keeps `/lich-su-diem-danh` and
 * a shared link opens the same tab. Styled as the default `Tabs` track with the selected tab on the
 * `primary` surface.
 * @param props.active - Which tab is open
 * @returns The tab strip
 */
export function AttendanceTabs({ active }: AttendanceTabsProps) {
  return (
    <nav aria-label="Điểm danh" className="flex">
      <div
        className={cn(
          tabsListVariants(),
          "h-11 max-sm:h-12 w-full sm:w-fit"
        )}
      >
        {TABS.map(({ key, label, href }) => {
          const isActive = key === active;
          return (
            <Link
              key={key}
              href={href}
              transitionTypes={PAGE_NAV_TRANSITION}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center rounded-[calc(var(--radius-inner)-3px)] border border-transparent px-5 py-1.5 text-base font-medium whitespace-nowrap text-foreground outline-none",
                "transition-[background-color,color,box-shadow] duration-[var(--duration-base)] ease-out-soft",
                "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
                isActive
                  ? "bg-primary font-semibold text-primary-foreground shadow-md"
                  : "hover:bg-foreground/5"
              )}
            >
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

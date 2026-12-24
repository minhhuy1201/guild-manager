"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, House } from "lucide-react";
import type { GuildSummary } from "@guild/shared/schemas";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROUTES } from "@/config/routes";
import { hasUnsavedWork } from "@/hooks/use-unsaved-work";
import { PAGE_NAV_TRANSITION } from "@/lib/page-transition";
import { cn } from "@/lib/utils";
import { useSwitchGuild } from "../hooks/use-switch-guild";
import { StaleGuildDialog } from "./stale-guild-dialog";
import { SwitchGuildDialog } from "./switch-guild-dialog";

interface GuildSwitcherProps {
  /** The Guild every request acts on right now */
  activeGuild: GuildSummary;
  /** Every Guild the Admin may pick */
  guilds: GuildSummary[];
  /** The header's brand block (seal and name): the trigger wears it */
  children: ReactNode;
  /** Layout classes of the brand block, so the trigger sits exactly where the plain link would */
  className?: string;
}

/**
 * The Admin's Guild picker, worn by the header's logo: pick a Guild and the page reloads on it, or
 * leave for the Federation's home page. A page with unsaved changes is asked about first. It also
 * covers the page once another tab moves to another Guild (`StaleGuildDialog`).
 * Everyone else gets the brand as a plain link, not this.
 * @param props.activeGuild - The Guild being managed
 * @param props.guilds - Every Guild on offer
 * @param props.children - The brand block shown as the trigger
 * @param props.className - Layout classes of the brand block
 * @returns The trigger and its menu
 */
export function GuildSwitcher({
  activeGuild,
  guilds,
  children,
  className,
}: GuildSwitcherProps) {
  const { switchGuild, switchAndDiscard, isSwitching } = useSwitchGuild();
  const [askedGuild, setAskedGuild] = useState<GuildSummary | null>(null);

  /**
   * Switch to the picked Guild, asking first when the page holds unsaved changes.
   * @param guildId - The picked Guild
   */
  function handlePick(guildId: string) {
    // Picking the open Guild is a no-op: a reload would only lose the page's drafts.
    if (guildId === activeGuild.id) return;

    const guild = guilds.find((candidate) => candidate.id === guildId);
    if (guild && hasUnsavedWork()) setAskedGuild(guild);
    else switchGuild(guildId);
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={isSwitching}
          aria-label={`Chọn bang, đang quản lý ${activeGuild.name}`}
          className={cn(
            className,
            "transition-colors duration-[var(--duration-fast)] hover:bg-foreground/5 disabled:opacity-60"
          )}
        >
          {children}
          {/* The chevron is what says "this opens"; under `xl` the seal alone leads, so it hides. */}
          <ChevronDown
            aria-hidden
            className="hidden size-4 shrink-0 text-muted-foreground xl:block"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          collisionAvoidance={{ align: "flip" }}
          className="w-auto min-w-56"
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel>Bang đang quản lý</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={activeGuild.id}
              onValueChange={(next) => handlePick(String(next))}
            >
              {guilds.map((guild) => (
                <DropdownMenuRadioItem key={guild.id} value={guild.id} closeOnClick>
                  {guild.name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              render={
                <Link
                  href={ROUTES.landing}
                  transitionTypes={PAGE_NAV_TRANSITION}
                />
              }
            >
              <House />
              Trang chủ
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <SwitchGuildDialog
        guild={askedGuild}
        onClose={() => setAskedGuild(null)}
        onConfirm={switchAndDiscard}
      />
      <StaleGuildDialog shownGuild={activeGuild} guilds={guilds} />
    </>
  );
}

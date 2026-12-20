"use client";

import { useTransition } from "react";
import { LogOut } from "lucide-react";

import {
  TAB_SLOT_CLASS,
  TAB_SLOT_IDLE_CLASS,
} from "@/components/shared/tab-slot";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROUTES } from "@/config/routes";
import { cn } from "@/lib/utils";
import { logout } from "../api/login-action";
import { accountInitials } from "../lib/account-initials";
import { discordAvatarUrl } from "../lib/discord-avatar";

interface UserMenuProps {
  /** Label of the signed-in user — character name or Discord name, null when unknown */
  label: string | null;
  /** Discord ID, used to build the avatar URL */
  discordId: string;
  /** Discord avatar hash from the last login, null on the default picture */
  avatarHash: string | null;
  /** `avatar`: the round avatar button of the header; `tab`: the "Tôi" slot of the phone's tab bar */
  variant: "avatar" | "tab";
}

/**
 * The account menu: the avatar in the header from `sm` up, the "Tôi" slot of the tab bar below it.
 * Clicking it opens a menu holding the name and Sign out.
 *
 * The header shows the avatar alone, so the name moves into the menu as its label — the shadcn
 * account-menu pattern: identity at the top, the destructive action last, a separator between them.
 *
 * Only rendered with a session: a signed-out visitor cannot reach any page other than `/dang-nhap`, so
 * there is no signed-out branch here.
 * @param props.label - Display label of the signed-in user
 * @param props.discordId - Discord ID used to build the avatar URL
 * @param props.avatarHash - Discord avatar hash
 * @param props.variant - Where the menu sits: the header or the tab bar
 * @returns The account trigger that opens the menu
 */
export function UserMenu({
  label,
  discordId,
  avatarHash,
  variant,
}: UserMenuProps) {
  const isTab = variant === "tab";
  const [isPending, startTransition] = useTransition();
  const avatarUrl = discordAvatarUrl(discordId, avatarHash);

  /**
   * Sign out: clear the session cookies, then load the login page afresh. A full load, not a client
   * navigation: it drops the TanStack Query cache, so the next person on a shared device never sees
   * the data of the one who left.
   */
  const handleLogout = () => {
    startTransition(async () => {
      await logout();
      window.location.assign(ROUTES.login);
    });
  };

  const accountLabel = label ? `Menu tài khoản - ${label}` : "Menu tài khoản";
  const avatar = (
    <Avatar size={isTab ? "default" : "lg"}>
      {avatarUrl && <AvatarImage src={avatarUrl} alt="" />}
      <AvatarFallback>{accountInitials(label)}</AvatarFallback>
    </Avatar>
  );

  return (
    <DropdownMenu>
      {isTab ? (
        <DropdownMenuTrigger
          disabled={isPending}
          aria-label={accountLabel}
          className={cn(TAB_SLOT_CLASS, TAB_SLOT_IDLE_CLASS)}
        >
          {avatar}
          Tôi
        </DropdownMenuTrigger>
      ) : (
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-lg"
              disabled={isPending}
              aria-label={accountLabel}
            />
          }
        >
          {avatar}
        </DropdownMenuTrigger>
      )}
      {/*
        Opens rightwards, and flips to align on the right edge of the avatar when there is not enough
        room - `shift`, Base UI's default, only slides the menu and can still leave it clipped. From
        the tab bar it opens upwards: the bar sits on the bottom edge.
      */}
      <DropdownMenuContent
        align={isTab ? "end" : "start"}
        side={isTab ? "top" : "bottom"}
        collisionAvoidance={{ align: "flip" }}
        className="min-w-48"
      >
        {label && (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel className="truncate text-foreground">
                {label}
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuGroup>
          <DropdownMenuItem
            variant="destructive"
            onClick={handleLogout}
            disabled={isPending}
          >
            <LogOut />
            Đăng xuất
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

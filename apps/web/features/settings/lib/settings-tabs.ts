import { GuildRole } from "@guild/shared/enums";
import { can, type Actor } from "@guild/shared/lib";

import {
  GUILD_LEADER_ONLY,
  SETTINGS_TAB,
  SETTINGS_TAB_ACCESS,
  type SettingsTab,
} from "@/config/settings-capabilities";

/** Roles that open the tab no Grant opens. */
const GUILD_LEADER_ROLES: readonly GuildRole[] = [
  GuildRole.ADMIN,
  GuildRole.GUILD_LEADER,
];

/**
 * The tabs the viewer may open.
 * @param actor - The viewer's role and Grants
 * @returns The granted tabs in display order, empty when none
 */
export function grantedTabs(actor: Actor): SettingsTab[] {
  return Object.values(SETTINGS_TAB).filter((tab) => {
    const access = SETTINGS_TAB_ACCESS[tab];

    return access === GUILD_LEADER_ONLY
      ? GUILD_LEADER_ROLES.includes(actor.role)
      : can(actor, access);
  });
}

/**
 * Pick the tab to show from the address.
 * @param value - The `tab` query parameter, null when absent
 * @param granted - The tabs the viewer may open, in display order
 * @returns The requested tab when granted, otherwise the first granted one; null when none is granted
 */
export function resolveTab(
  value: string | null,
  granted: readonly SettingsTab[]
): SettingsTab | null {
  return granted.find((tab) => tab === value) ?? granted[0] ?? null;
}

import { Capability } from "@guild/shared/enums";

/** The settings page tabs, in display order. */
export const SETTINGS_TAB = {
  battles: "battles",
  members: "members",
  leaves: "leaves",
  guild: "guild",
} as const;

/** One of the settings tabs. */
export type SettingsTab = (typeof SETTINGS_TAB)[keyof typeof SETTINGS_TAB];

/** A tab no Grant opens: only an Admin or a Guild Leader sees it. */
export const GUILD_LEADER_ONLY = "guildLeader";

/** What opens a settings tab: a Capability, or being an Admin or a Guild Leader. */
export type SettingsTabAccess = Capability | typeof GUILD_LEADER_ONLY;

/**
 * What opens each settings tab. The "Bang hội" tab shows a Guild Leader their own Guild's Discord
 * setup; its class-role block stays Admin only inside the tab.
 */
export const SETTINGS_TAB_ACCESS: Record<SettingsTab, SettingsTabAccess> = {
  [SETTINGS_TAB.battles]: Capability.SCHEDULE,
  [SETTINGS_TAB.members]: Capability.MEMBERS,
  [SETTINGS_TAB.leaves]: Capability.ATTENDANCE,
  [SETTINGS_TAB.guild]: GUILD_LEADER_ONLY,
};

/**
 * The Capabilities that each open a tab of the settings page; holding any one opens the page. An
 * Admin and a Guild Leader hold them all, so the tab only they see needs no entry here.
 */
export const SETTINGS_CAPABILITIES: readonly Capability[] = Object.values(
  SETTINGS_TAB_ACCESS
).filter((access): access is Capability => access !== GUILD_LEADER_ONLY);

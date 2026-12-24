import {
  purposeAcceptsChannelKind,
  type BotChannelPurpose,
} from "@guild/shared/enums";
import type {
  DiscordChannelOption,
  DiscordRoleOption,
} from "@guild/shared/schemas";

/** One entry of a role or channel dropdown. */
export interface PickOption {
  id: string;
  label: string;
  /** The channel's category, shown after its name */
  detail?: string;
}

/**
 * Put the saved id first when the server's list no longer has it, so the dropdown still shows what
 * is saved instead of looking empty, and saving again does not silently clear it.
 * @param options - The server's list
 * @param current - The saved id, null when none
 * @param missingLabel - How to name a saved id the list lacks
 * @returns The list, with the missing saved id first when there is one
 */
function withCurrent(
  options: PickOption[],
  current: string | null,
  missingLabel: (id: string) => string
): PickOption[] {
  if (current === null || options.some((option) => option.id === current)) {
    return options;
  }

  return [{ id: current, label: missingLabel(current) }, ...options];
}

/**
 * The entries of a role dropdown.
 * @param roles - The server's roles, in the server's order
 * @param current - The saved role id, null when none
 * @returns One entry per role, plus the saved one when the server lost it
 */
export function rolePickOptions(
  roles: readonly DiscordRoleOption[],
  current: string | null
): PickOption[] {
  return withCurrent(
    roles.map((role) => ({ id: role.id, label: `@${role.name}` })),
    current,
    (id) => `Role không còn trên server (${id})`
  );
}

/**
 * The entries of a class channel dropdown. The bot only links to a class channel and never posts
 * there, so every kind is listed, forum and media included.
 * @param channels - The channels the bot can see, in the server's order
 * @param current - The saved channel id, null when none
 * @returns One entry per channel, plus the saved one when the bot no longer sees it
 */
export function classChannelPickOptions(
  channels: readonly DiscordChannelOption[],
  current: string | null
): PickOption[] {
  return toChannelOptions(channels, current);
}

function toChannelOptions(
  channels: readonly DiscordChannelOption[],
  current: string | null
): PickOption[] {
  return withCurrent(
    channels.map((channel) => ({
      id: channel.id,
      label: `#${channel.name}`,
      detail: channel.category ?? undefined,
    })),
    current,
    (id) => `Kênh bot không thấy (${id})`
  );
}

/**
 * The entries of a channel dropdown for one purpose; forum and media channels are listed only where
 * the purpose accepts them.
 * @param purpose - What the dropdown picks a channel for
 * @param channels - The channels the bot can see, in the server's order
 * @param current - The saved channel id, null when none
 * @returns One entry per channel, plus the saved one when the bot no longer sees it
 */
export function channelPickOptions(
  purpose: BotChannelPurpose,
  channels: readonly DiscordChannelOption[],
  current: string | null
): PickOption[] {
  return toChannelOptions(
    channels.filter((channel) => purposeAcceptsChannelKind(purpose, channel.kind)),
    current
  );
}

/**
 * How many picks differ from what is saved.
 * @param saved - The saved picks, by key
 * @param draft - The picks on screen, by the same keys
 * @returns The number of keys whose value changed
 */
export function changedCount<K extends string>(
  saved: Record<K, string | null>,
  draft: Record<K, string | null>
): number {
  return (Object.keys(saved) as K[]).filter((key) => saved[key] !== draft[key])
    .length;
}

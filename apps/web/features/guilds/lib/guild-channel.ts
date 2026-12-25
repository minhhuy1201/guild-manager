const CHANNEL_NAME = "active-guild";

let channel: BroadcastChannel | null = null;

/**
 * The channel that tells the browser's other tabs which Guild was picked; a message is its slug.
 * One object per tab, for both sending and listening: a `BroadcastChannel` never hears its own
 * messages, so the tab that switches is not told about its own switch.
 * @returns The tab's channel, opened on first use
 */
export function guildChannel(): BroadcastChannel {
  channel ??= new BroadcastChannel(CHANNEL_NAME);
  return channel;
}

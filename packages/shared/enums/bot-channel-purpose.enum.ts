/**
 * What a Guild's Discord channel is for. Each Guild picks one channel per purpose in the settings
 * page, or with `/cau-hinh-kenh` typed in that channel. Must match Prisma's `BotChannelPurpose`.
 */
export enum BotChannelPurpose {
  /** Where the line-up is announced and the Team notice links to */
  BANG_CHIEN = "BANG_CHIEN",
  /** Where a member who cannot make it says so; the line-up announcement links to it */
  BAO_BAN = "BAO_BAN",
  /** Linked from the `/chao-mung` welcome */
  NGHICH_THUY_HAN = "NGHICH_THUY_HAN",
  /** Where a new member posts their gear; linked from the `/chao-mung` welcome */
  KHAM_ACC = "KHAM_ACC",
  /** Cat race summaries */
  GENERAL_NOTI = "GENERAL_NOTI",
  /** Where the bot reports a failed run or the members it could not reach */
  ADMIN_ALERT = "ADMIN_ALERT",
  /** Where new POV submissions are posted */
  POV = "POV",
}

/** Vietnamese display label per purpose, keys in display order. */
export const BOT_CHANNEL_PURPOSE_LABEL: Record<BotChannelPurpose, string> = {
  [BotChannelPurpose.BANG_CHIEN]: "Bang chiến",
  [BotChannelPurpose.BAO_BAN]: "Báo bận",
  [BotChannelPurpose.NGHICH_THUY_HAN]: "Nghịch Thuỷ Hàn",
  [BotChannelPurpose.KHAM_ACC]: "Khám acc",
  [BotChannelPurpose.GENERAL_NOTI]: "Thông báo chung",
  [BotChannelPurpose.ADMIN_ALERT]: "Cảnh báo admin",
  [BotChannelPurpose.POV]: "POV",
};

/** Purposes in display order. */
export const BOT_CHANNEL_PURPOSES: BotChannelPurpose[] = Object.values(BotChannelPurpose);

/** What kind of Discord channel a dropdown option is. */
export const DISCORD_CHANNEL_KINDS = ["text", "announcement", "forum", "media"] as const;

export type DiscordChannelKind = (typeof DISCORD_CHANNEL_KINDS)[number];

/** Kinds treated as not accepting a plain bot message (unverified, see decision log); they are only mentioned with `<#id>`. */
const MENTION_ONLY_KINDS: ReadonlySet<DiscordChannelKind> = new Set(["forum", "media"]);

/**
 * Purposes where the bot only mentions the channel (`<#id>`) and never posts into it, so a forum or
 * media channel is allowed. The one place this rule lives; the other purposes get text and
 * announcement channels only.
 */
const MENTION_ONLY_PURPOSES: ReadonlySet<BotChannelPurpose> = new Set([
  BotChannelPurpose.KHAM_ACC,
  BotChannelPurpose.NGHICH_THUY_HAN,
  BotChannelPurpose.BAO_BAN,
]);

/**
 * Whether a channel of this kind may be picked for this purpose.
 * @param purpose - What the channel is for
 * @param kind - The channel's kind
 * @returns False for a forum or media channel on a purpose where the bot posts
 */
export function purposeAcceptsChannelKind(
  purpose: BotChannelPurpose,
  kind: DiscordChannelKind
): boolean {
  return !MENTION_ONLY_KINDS.has(kind) || MENTION_ONLY_PURPOSES.has(purpose);
}

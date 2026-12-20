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

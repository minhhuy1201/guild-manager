import type { FormationAnnouncementLinks } from "@guild/shared/lib";

const guildRoleId = process.env.NEXT_PUBLIC_DISCORD_GUILD_ROLE_ID;
const baoBanChannelId = process.env.NEXT_PUBLIC_DISCORD_BAO_BAN_CHANNEL_ID;

// Inlined at build time like NEXT_PUBLIC_API_URL (config/api.ts), so a production build without
// them is already broken: the copied announcement would ping nobody. Fail the build instead.
if (process.env.NODE_ENV === "production" && (!guildRoleId || !baoBanChannelId)) {
  throw new Error(
    "Thiếu NEXT_PUBLIC_DISCORD_GUILD_ROLE_ID hoặc NEXT_PUBLIC_DISCORD_BAO_BAN_CHANNEL_ID — phải khai báo trước khi build production."
  );
}

/**
 * The ids the formation announcement mentions, the same values as the API's
 * `DISCORD_GUILD_ROLE_ID` and `DISCORD_BAO_BAN_CHANNEL_ID`. Read only to build the text an admin
 * copies when the bot could not post it, so pasting it pings the role and links the channel exactly
 * as the bot's message would.
 *
 * Null in development when unset: the copy then spells the mentions as plain names.
 */
export const ANNOUNCEMENT_LINKS: FormationAnnouncementLinks | null =
  guildRoleId && baoBanChannelId ? { guildRoleId, baoBanChannelId } : null;

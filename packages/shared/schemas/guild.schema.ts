import { z } from "zod";

import {
  BotChannelPurpose,
  DISCORD_CHANNEL_KINDS,
} from "../enums/bot-channel-purpose.enum";
import { GuildClass } from "../enums/guild-class.enum";

/**
 * A Guild row id, e.g. "giang-ho". A string and not an enum: Guilds are rows in the database, and an
 * enum would be a second list to keep in step with that table.
 */
export const guildIdSchema = z.string().min(1);

export type GuildId = z.infer<typeof guildIdSchema>;

/** Body of the web app's POST to pick the Guild an Admin manages. */
export const switchGuildSchema = z.object({ guildId: guildIdSchema });

export type SwitchGuildInput = z.infer<typeof switchGuildSchema>;

/** Header the web app sends the active Guild in. The API reads it for an Admin only. */
export const GUILD_HEADER = "x-guild-id";

/** A Guild as a picker or a header shows it. */
export const guildSummarySchema = z.object({
  id: guildIdSchema,
  name: z.string(),
  /** Whether the Guild has a Discord role set; false = not linked to Discord yet */
  isLinked: z.boolean(),
});

export type GuildSummary = z.infer<typeof guildSummarySchema>;

/** Discord snowflake: 17-19 digits. */
export const DISCORD_ID_PATTERN = /^\d{17,19}$/;

/** A Discord role or channel id picked from the server's list. */
const discordSnowflakeSchema = z.string().regex(DISCORD_ID_PATTERN, {
  message: "Id Discord phải gồm 17–19 chữ số.",
});

/** One id per purpose; null = not picked yet. Every purpose is present, so a form sends them all. */
const guildChannelsSchema = z.record(
  z.enum(BotChannelPurpose),
  discordSnowflakeSchema.nullable(),
);

/**
 * One chat channel id per class; null = not picked yet. Every class is present. Unlike a class role,
 * one channel may serve two classes.
 */
const classChannelsSchema = z.record(
  z.enum(GuildClass),
  discordSnowflakeSchema.nullable(),
);

/**
 * Body of PUT /guilds/discord: the active Guild's role, its seven channels and its class channels,
 * replaced whole.
 */
export const updateGuildDiscordConfigSchema = z.object({
  /** null unlinks the Guild from Discord */
  roleId: discordSnowflakeSchema.nullable(),
  channels: guildChannelsSchema,
  classChannels: classChannelsSchema,
});

export type UpdateGuildDiscordConfigInput = z.infer<
  typeof updateGuildDiscordConfigSchema
>;

/** One Guild's Discord configuration, as the "Bang hội" tab shows it. */
export const guildDiscordConfigSchema = updateGuildDiscordConfigSchema.extend({
  guildId: guildIdSchema,
  /** Display name, so the tab says which Guild it configures */
  guildName: z.string(),
});

export type GuildDiscordConfig = z.infer<typeof guildDiscordConfigSchema>;

/**
 * The two Discord ids the team builder's manual announcement mentions (GET
 * /team-builder/announcement-links): the active Guild's role and its "Báo bận" channel. null = not
 * picked yet in the "Bang hội" tab.
 */
export const guildAnnouncementLinksSchema = z.object({
  guildRoleId: discordSnowflakeSchema.nullable(),
  baoBanChannelId: discordSnowflakeSchema.nullable(),
});

export type GuildAnnouncementLinks = z.infer<
  typeof guildAnnouncementLinksSchema
>;

/**
 * The Discord role of each class, for the whole Federation (GET and PUT /guilds/class-roles). Every
 * class is present; null = no role picked. One role can mark one class only, otherwise a sign-in
 * could not tell which class a member plays.
 */
export const classRolesSchema = z
  .record(z.enum(GuildClass), discordSnowflakeSchema.nullable())
  .refine(
    (roles) => {
      const picked = Object.values(roles).filter((id) => id !== null);

      return new Set(picked).size === picked.length;
    },
    { message: "Mỗi role chỉ gán được cho một phái." },
  );

export type ClassRoles = z.infer<typeof classRolesSchema>;

/** A role of the Discord server, for a dropdown. */
export const discordRoleOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
});

export type DiscordRoleOption = z.infer<typeof discordRoleOptionSchema>;

/** A text, announcement, forum or media channel of the Discord server the bot can see, for a dropdown. */
export const discordChannelOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(DISCORD_CHANNEL_KINDS),
  /** Name of the category the channel sits under; null at the top level */
  category: z.string().nullable(),
});

export type DiscordChannelOption = z.infer<typeof discordChannelOptionSchema>;

/** GET /guilds/discord/server: what the dropdowns offer, read live from Discord with the bot token. */
export const discordServerOptionsSchema = z.object({
  roles: z.array(discordRoleOptionSchema),
  channels: z.array(discordChannelOptionSchema),
});

export type DiscordServerOptions = z.infer<typeof discordServerOptionsSchema>;

import { z } from "zod";

import { Capability } from "../enums/capability.enum";
import { GrantableCommand } from "../enums/grantable-command.enum";
import { GuildClass } from "../enums/guild-class.enum";
import { GuildRole } from "../enums/role.enum";
import { characterSchema, createCharacterSchema } from "./character.schema";
import { guildSummarySchema } from "./guild.schema";

/** Payload asking for a fresh token pair once the access token expired. */
export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, "Thiếu refresh token."),
});

export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;

/** Payload trading a one-time code (issued by the API at the end of the OAuth callback) for a JWT pair. */
export const discordExchangeSchema = z.object({
  code: z.string().min(1, "Thiếu mã đăng nhập."),
});

export type DiscordExchangeInput = z.infer<typeof discordExchangeSchema>;

/**
 * What the "Hoàn tất hồ sơ" page shows for a pending registration: the Guild the player is joining
 * and the prefills. Carries no Discord ID, so the token alone reveals nothing but a name.
 */
export const pendingRegistrationSchema = z.object({
  /** The Guild the Guild role put the player in */
  guild: guildSummarySchema,
  /** Server nickname, else the Discord name */
  suggestedName: z.string(),
  /** Set when the player holds exactly one class role; null = they pick from the list */
  suggestedClass: z.enum(GuildClass).nullable(),
});

export type PendingRegistration = z.infer<typeof pendingRegistrationSchema>;

/** Body of POST /auth/register: the pending-registration token and what the player confirmed. */
export const completeRegistrationSchema = z.object({
  token: z.string().min(1, "Thiếu mã đăng ký."),
  name: createCharacterSchema.shape.name,
  guildClass: createCharacterSchema.shape.guildClass,
});

export type CompleteRegistrationInput = z.infer<
  typeof completeRegistrationSchema
>;

/** Session info the API returns — never contains a Discord token. */
export const sessionUserSchema = z.object({
  discordId: z.string(),
  discordUsername: z.string().nullable(),
  /**
   * Discord avatar hash from the last login — the hash only, not a full URL. The web
   * app builds the CDN URL from it and `discordId`; null means unread or a default avatar.
   */
  discordAvatar: z.string().nullable(),
  role: z.enum(GuildRole),
  /** Capabilities granted to this Manager; empty for every other role */
  capabilities: z.array(z.enum(Capability)),
  /** Admin Discord commands granted to this Manager; empty for every other role */
  grantedCommands: z.array(z.enum(GrantableCommand)),
  /** Character bound to this account; null only for a rescue admin */
  character: characterSchema.nullable(),
  /** The Guild this account belongs to; null only for a rescue admin */
  homeGuild: guildSummarySchema.nullable(),
  /** The Guild every request of this session acts on */
  activeGuild: guildSummarySchema,
  /** Every Guild, for an Admin's picker; empty for every other role */
  guilds: z.array(guildSummarySchema),
});

/** Token pair issued after a successful code exchange or refresh. */
export const authTokensSchema = z.object({
  /** Used for authenticated requests (1 day) */
  accessToken: z.string(),
  /** Used to request a new token pair (1 week) */
  refreshToken: z.string(),
  user: sessionUserSchema,
});

export type SessionUser = z.infer<typeof sessionUserSchema>;

export type AuthTokens = z.infer<typeof authTokensSchema>;

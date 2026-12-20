/**
 * Lifetimes of the login tokens.
 * Constants rather than env variables because nothing needs them to differ per environment.
 */

/** Access token lifetime — used for every authenticated request. */
export const ACCESS_TOKEN_TTL = '1d';

/** Refresh token lifetime — decides how long until the user must sign in again. */
export const REFRESH_TOKEN_TTL = '7d';

/** Lifetime of the OAuth `state` token — only needs to cover one round of clicking "Authorize". */
export const OAUTH_STATE_TTL = '5m';

/** Lifetime of the JWT exchange code (milliseconds) — enough for one redirect, no more. */
export const EXCHANGE_TTL_MS = 60_000;

/** Lifetime of a pending registration (milliseconds): long enough to read a form and type a name. */
export const PENDING_REGISTRATION_TTL_MS = 15 * 60_000;

/** Error codes sent to the web app on the query string; the web app maps them to Vietnamese text. */
export const AUTH_ERROR = {
  /** The user clicked Cancel on Discord's authorize screen */
  denied: 'tu-choi',
  /** No role of a Guild linked to Discord, and not a member of an unlinked Guild */
  notMember: 'khong-thuoc-bang',
  /** The user holds the role of both Guilds */
  duplicateGuildRole: 'trung-role-bang',
  /** The Discord account is not in the Federation's server */
  notInServer: 'khong-o-server',
  /** State malformed, expired, or of the wrong type */
  expired: 'phien-het-han',
  /** Discord was unreachable */
  upstream: 'discord-loi',
} as const;

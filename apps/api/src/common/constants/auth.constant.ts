/**
 * JWT constants and types shared by the guards (`common/`) and the auth module (`modules/auth`).
 * They live in `common/` because guards may not import from `modules/`.
 */
import type {
  Capability,
  GrantableCommand,
  GuildRole,
} from '@guild/shared/enums';
import type { GuildId } from '@guild/shared/schemas';

/**
 * Guild role. The real definition is in `@guild/shared/enums` because the value crosses the network
 * (`/auth/me`, JWT payload); re-exported here so guards need not know the package path.
 */
export { GuildRole } from '@guild/shared/enums';

/**
 * Token type, written into the payload so one type cannot stand in for another.
 * `oauthState` is a short-lived token carried in the OAuth `state` parameter — not a session.
 */
export const TOKEN_TYPE = {
  access: 'access',
  refresh: 'refresh',
  oauthState: 'oauth_state',
} as const;

export type TokenType = (typeof TOKEN_TYPE)[keyof typeof TOKEN_TYPE];

/** What is signed into an access/refresh token. */
export interface JwtPayload {
  /** Discord ID of the signed-in user — the key back to a Character */
  sub: string;
  /** Guild role at the time the token was issued */
  role: GuildRole;
  /** Whether this is an access or a refresh token */
  type: TokenType;
}

/**
 * The caller as a request sees them. The `role` is the one stored today, not the one the token was
 * issued with, and a Manager's Grants come with it; both are read on this very request for every
 * token, so a demotion or a revoked Grant stops working at the next request instead of at the
 * token's expiry.
 */
export interface RequestActor extends JwtPayload {
  /** Character row id; null when the caller has no member row. Set by JwtAuthGuard, absent on hand-built actors. */
  memberId?: string | null;
  /** Capabilities granted to this Manager; empty for every other role */
  capabilities: Capability[];
  /** Admin Discord commands granted to this Manager; empty for every other role */
  grantedCommands: GrantableCommand[];
}

/**
 * The caller as `JwtAuthGuard` leaves them on an HTTP request: a `RequestActor` plus the Guild they
 * belong to and the Guild this request acts on. Separate from `RequestActor` because hand-built
 * actors (tests, services taking a caller) need neither.
 */
export interface GuildScopedActor extends RequestActor {
  /** The Guild of the member row; null only for a rescue admin */
  homeGuildId: GuildId | null;
  /** The active Guild: an Admin's pick, everyone else's own */
  guildId: GuildId;
}

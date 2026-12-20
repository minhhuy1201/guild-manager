/** Discord's OAuth2 endpoints — constants, not per-environment config. */
const AUTHORIZE_URL = 'https://discord.com/oauth2/authorize';
const TOKEN_URL = 'https://discord.com/api/oauth2/token';
const PROFILE_URL = 'https://discord.com/api/users/@me';

/** The user's member object in one server; needs the `guilds.members.read` scope. */
const serverMemberUrl = (serverId: string): string =>
  `https://discord.com/api/users/@me/guilds/${encodeURIComponent(serverId)}/member`;

/**
 * `identify` reads who the user is; `guilds.members.read` reads their roles and nickname in the
 * Federation's server, which decide their Guild and class. Nothing else is asked for.
 */
const SCOPE = 'identify guilds.members.read';

/** Discord answers 404 for "not a member of this guild" (error 10004 or 10007). */
const NOT_FOUND = 404;

/** Discord Application config, read from environment variables. */
export interface DiscordConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

/** The part of a Discord profile the system actually uses. */
export interface DiscordProfile {
  /** Snowflake — the key back to a Character */
  id: string;
  /** Display name, used only so an admin can confirm the right person was assigned */
  username: string;
  /**
   * Avatar hash — the hash only, not a URL. null when the user keeps the default avatar.
   * A hash rather than a URL because the CDN URL format is Discord's business.
   */
  avatar: string | null;
}

/** What the Discord server says about the user: the part of the member object the sign-in uses. */
export interface DiscordServerMember {
  /** Ids of the roles the user holds */
  roleIds: string[];
  /** Server nickname, null when none is set */
  nick: string | null;
}

/** The result of trading the code: the profile, and the user token for the member read right after. */
export interface DiscordSignIn {
  profile: DiscordProfile;
  /**
   * The user's Discord access token. Never stored or logged: it lives in the callback's local
   * variables just long enough for `readServerMember`.
   */
  accessToken: string;
}

/**
 * Build the URL sending the user to Discord's authorize page.
 * @param config - Discord Application config
 * @param state - Short-lived state token, returned verbatim by Discord in the callback
 * @returns The absolute redirect URL
 */
export function buildAuthorizeUrl(
  config: DiscordConfig,
  state: string,
): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', SCOPE);
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('state', state);

  return url.toString();
}

/**
 * Trade `code` for a Discord access token, then read the user's profile.
 *
 * That access token is **never stored**: it serves the `/users/@me` call right below and the member
 * read the caller makes next. The bot uses its own token, so keeping the user token would just be
 * one more thing to protect.
 * @param config - Discord Application config
 * @param code - Authorization code Discord sent with the callback
 * @returns The minimal Discord profile and the user token
 * @throws Error when Discord refuses the code exchange or the profile read
 */
export async function exchangeCodeForProfile(
  config: DiscordConfig,
  code: string,
): Promise<DiscordSignIn> {
  const tokenResponse = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: config.redirectUri,
    }),
  });

  if (!tokenResponse.ok) {
    throw new Error(`Discord từ chối đổi code (${tokenResponse.status}).`);
  }

  const { access_token: accessToken } = (await tokenResponse.json()) as {
    access_token?: string;
  };
  if (!accessToken) throw new Error('Discord không trả access token.');

  const profileResponse = await fetch(PROFILE_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!profileResponse.ok) {
    throw new Error(
      `Không đọc được hồ sơ Discord (${profileResponse.status}).`,
    );
  }

  const profile = (await profileResponse.json()) as {
    id?: string;
    username?: string;
    avatar?: string | null;
  };
  if (!profile.id || !profile.username) {
    throw new Error('Hồ sơ Discord thiếu id hoặc username.');
  }

  // `avatar` may be absent: an account on the default picture has no hash at all.
  return {
    accessToken,
    profile: {
      id: profile.id,
      username: profile.username,
      avatar: profile.avatar ?? null,
    },
  };
}

/**
 * Read the user's roles and nickname in the Federation's Discord server.
 * @param accessToken - The user's token from `exchangeCodeForProfile`
 * @param serverId - Id of the Discord server
 * @returns The member, or null when the user is not in the server
 * @throws Error when Discord answers anything but the member or a 404, so an outage is not read as
 * "not in the server"
 */
export async function readServerMember(
  accessToken: string,
  serverId: string,
): Promise<DiscordServerMember | null> {
  const response = await fetch(serverMemberUrl(serverId), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (response.status === NOT_FOUND) return null;
  if (!response.ok) {
    throw new Error(`Không đọc được thành viên server (${response.status}).`);
  }

  const member = (await response.json()) as {
    roles: string[];
    nick?: string | null;
  };

  // `nick` is absent or null without a server nickname; an empty one carries nothing to prefill.
  return {
    roleIds: member.roles,
    nick: member.nick?.trim() || null,
  };
}

import { randomBytes } from 'node:crypto';

import {
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { GuildRole, type GuildClass } from '@guild/shared/enums';
import { assertNever } from '@guild/shared/lib';
import {
  pendingRegistrationSchema,
  sessionUserSchema,
  type AuthTokens,
  type CompleteRegistrationInput,
  type DiscordExchangeInput,
  type PendingRegistration,
  type RefreshTokenInput,
  type SessionUser,
} from '@guild/shared/schemas';

import type { GuildId, GuildSummary } from '@guild/shared/schemas';

import {
  Clock,
  TOKEN_TYPE,
  readToken,
  resolveActiveGuild,
  type JwtPayload,
} from '../../common';
import { verifyResponse, type AppConfigService } from '../../config';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  CharactersService,
  memberRole,
  toCharacter,
  type GuildMemberRow,
} from '../characters/characters.public';
import { GuildsService } from '../guilds/guilds.public';
import { ActorLookupService } from './actor-lookup.service';
import { isRescueAdmin } from './actor-identity';
import {
  ACCESS_TOKEN_TTL,
  AUTH_ERROR,
  EXCHANGE_TTL_MS,
  OAUTH_STATE_TTL,
  PENDING_REGISTRATION_TTL_MS,
  REFRESH_TOKEN_TTL,
} from './auth.constant';
import {
  buildAuthorizeUrl,
  exchangeCodeForProfile,
  readServerMember,
  type DiscordConfig,
  type DiscordProfile,
  type DiscordSignIn,
} from './discord-oauth';
import { resolveMembership, type Membership } from './membership';
import { safeRedirect, webUrl } from './oauth-redirect';

/** One message for every unusable-session case — telling them apart is free information. */
const SESSION_EXPIRED = 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.';

/** Same for a pending registration that is unknown, used or expired. */
const REGISTRATION_EXPIRED =
  'Bước hoàn tất hồ sơ đã hết hạn, vui lòng đăng nhập lại.';

/** Path of the web app's "Hoàn tất hồ sơ" page. */
const REGISTER_PATH = '/dang-nhap/hoan-tat';

/** Path of the web app's login page. */
const LOGIN_PATH = '/dang-nhap';

/** Path of the web app's route handler that receives the exchange code. */
const CALLBACK_PATH = '/dang-nhap/discord';

/**
 * Discord OAuth2 authentication and JWT issuance.
 *
 * Identity comes from the `Character.discordId` column filled in by an admin: signing in is a lookup,
 * and no match means no entry at all. `DISCORD_ADMIN_IDS` is the single rescue path for when nobody
 * has been assigned an ID yet.
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    // AppConfigService is only a type alias of ConfigService<Env>, so the token must be explicit.
    @Inject(ConfigService) private readonly config: AppConfigService,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly characters: CharactersService,
    private readonly actors: ActorLookupService,
    private readonly guilds: GuildsService,
    private readonly clock: Clock,
  ) {}

  /**
   * Build the URL sending the user to Discord, carrying the signed state.
   * @param redirect - Path to return to after login
   * @returns The absolute Discord redirect URL
   */
  async authorizeUrl(redirect?: string): Promise<string> {
    const state = await this.jwt.signAsync(
      {
        sub: randomBytes(16).toString('base64url'),
        type: TOKEN_TYPE.oauthState,
        redirect: safeRedirect(redirect),
      },
      { expiresIn: OAUTH_STATE_TTL },
    );

    return buildAuthorizeUrl(this.discordConfig, state);
  }

  /**
   * Handle Discord's callback and say where the user should be redirected.
   *
   * Never throws: the browser is in the middle of a redirect chain, not inside a fetch call, so every
   * failure must become a URL carrying an error code.
   * @param query - Parameters Discord attached to the callback
   * @returns The absolute URL for the Location header
   */
  async handleCallback(query: {
    code?: string;
    state?: string;
    error?: string;
  }): Promise<string> {
    // Two different stories, and telling the second as the first is how someone following a stale
    // authorize link was told they had pressed Cancel. `error` is Discord reporting the user's
    // choice; a callback with no `code` or no `state` is a link that no longer works.
    if (query.error) return this.errorUrl(AUTH_ERROR.denied, '/');
    if (!query.code || !query.state) {
      return this.errorUrl(AUTH_ERROR.expired, '/');
    }

    const state = await this.readState(query.state);
    if (!state) return this.errorUrl(AUTH_ERROR.expired, '/');

    const signIn = await exchangeCodeForProfile(
      this.discordConfig,
      query.code,
    ).catch(() => null);
    if (!signIn) return this.errorUrl(AUTH_ERROR.upstream, state.redirect);

    // The database reads and writes after the exchange can reject too; the browser still needs a URL.
    return this.signInUrl(signIn, state.redirect).catch((error: unknown) => {
      this.logger.error(
        'Đăng nhập Discord thất bại sau khi đổi mã',
        error as Error,
      );

      return this.errorUrl(AUTH_ERROR.upstream, state.redirect);
    });
  }

  /**
   * Decide the member's standing from the Discord profile, write what the sign-in changes, and say
   * where to send them.
   * @param signIn - The profile and access token Discord returned
   * @param redirect - Path to return to after login
   * @returns The absolute URL for the Location header
   */
  private async signInUrl(
    signIn: DiscordSignIn,
    redirect: string,
  ): Promise<string> {
    const { profile, accessToken } = signIn;
    const existing = await this.characters.findByDiscordId(profile.id);
    const isRescue = isRescueAdmin(
      profile.id,
      this.config.get('DISCORD_ADMIN_IDS', { infer: true }),
    );

    // A rescue admin is never judged by Discord, so an outage of the member read cannot lock them out.
    const read = isRescue
      ? { member: null }
      : await readServerMember(
          accessToken,
          this.config.get('DISCORD_GUILD_ID', { infer: true }),
        )
          .then((member) => ({ member }))
          .catch(() => null);
    if (!read) return this.errorUrl(AUTH_ERROR.upstream, redirect);

    const membership = resolveMembership({
      member: read.member,
      discordName: profile.username,
      guilds: await this.guilds.roleMarks(),
      classRoles: await this.guilds.classOfRole(),
      existing: existing
        ? {
            guildId: existing.guildId,
            role: memberRole(existing) ?? GuildRole.MEMBER,
          }
        : null,
      isRescue,
    });

    switch (membership.kind) {
      case 'rescue':
        if (existing) await this.touchLogin(existing, profile, null);
        return this.exchangeUrl(profile.id, redirect);
      case 'admin':
        await this.touchLogin(
          existingOf(existing),
          profile,
          membership.syncClass,
        );
        return this.exchangeUrl(profile.id, redirect);
      case 'member': {
        const member = existingOf(existing);
        if (membership.moveFrom !== null) {
          await this.characters.moveToGuild(
            member.id,
            membership.guildId,
            'SIGN_IN',
          );
        }
        await this.touchLogin(member, profile, membership.syncClass);
        return this.exchangeUrl(profile.id, redirect);
      }
      case 'register':
        return this.startRegistration(profile, membership, redirect);
      case 'refused':
        return this.errorUrl(membership.reason, redirect);
      default:
        return assertNever(membership);
    }
  }

  /**
   * What the "Hoàn tất hồ sơ" page shows for a pending registration.
   * @param token - The pending-registration token from the page's URL
   * @returns The Guild being joined and the prefilled name and class
   * @throws UnauthorizedException when the token is unknown, used, or older than 15 minutes
   */
  async pendingRegistration(token: string): Promise<PendingRegistration> {
    const row = await this.prisma.pendingRegistration.findFirst({
      where: { id: token, usedAt: null, expiresAt: { gt: this.clock.now() } },
    });
    if (!row) throw new UnauthorizedException(REGISTRATION_EXPIRED);

    const guilds = await this.guilds.list();

    return verifyResponse(pendingRegistrationSchema, {
      guild: guildOf(guilds, row.guildId),
      suggestedName: row.suggestedName,
      suggestedClass: row.suggestedClass as GuildClass | null,
    } satisfies PendingRegistration);
  }

  /**
   * Finish a registration: create the member the player confirmed and sign them in.
   * @param input - The token and the confirmed in-game name and class
   * @returns The token pair and session info
   * @throws UnauthorizedException when the token is unknown, already used, or older than 15 minutes
   * @throws ConflictException when the Discord ID got a member row while the registration waited
   */
  async completeRegistration(
    input: CompleteRegistrationInput,
  ): Promise<AuthTokens> {
    const now = this.clock.now();

    // Consume with an atomic update, as `exchange` does: two requests on one token, only one wins.
    const consumed = await this.prisma.pendingRegistration.updateMany({
      where: { id: input.token, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (consumed.count !== 1)
      throw new UnauthorizedException(REGISTRATION_EXPIRED);

    const row = await this.prisma.pendingRegistration.findUniqueOrThrow({
      where: { id: input.token },
    });

    await this.characters.register({
      guildId: row.guildId,
      name: input.name,
      guildClass: input.guildClass,
      discordId: row.discordId,
      discordUsername: row.discordUsername,
      discordAvatar: row.discordAvatar,
    });

    return this.issueTokens(row.discordId);
  }

  /**
   * Trade the one-time code for a JWT pair.
   * @param input - Code from the query string the API just redirected the web app to
   * @returns The token pair and session info
   * @throws UnauthorizedException when the code is wrong, already used, or older than 60 seconds
   */
  async exchange(input: DiscordExchangeInput): Promise<AuthTokens> {
    const now = this.clock.now();

    // Sweep expired rows right here rather than running a cron over a table of a few rows.
    await this.prisma.authExchange.deleteMany({
      where: { expiresAt: { lt: now } },
    });

    // Consume the code with an atomic update: two requests on one code, only one wins.
    const consumed = await this.prisma.authExchange.updateMany({
      where: { id: input.code, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (consumed.count !== 1) throw new UnauthorizedException(SESSION_EXPIRED);

    const row = await this.prisma.authExchange.findUnique({
      where: { id: input.code },
    });
    if (!row) throw new UnauthorizedException(SESSION_EXPIRED);

    return this.issueTokens(row.discordId);
  }

  /**
   * Trade a valid refresh token for a new token pair.
   *
   * This is where removing someone from the system takes effect: once `discordId` is unlinked from
   * every character (and is not on the rescue list), the session ends.
   * @param input - The current refresh token
   * @returns The new token pair and session info
   * @throws UnauthorizedException when the token is invalid/expired or the person left the guild
   */
  async refresh(input: RefreshTokenInput): Promise<AuthTokens> {
    const payload = await readToken(
      input.refreshToken,
      (token) => this.jwt.verifyAsync<JwtPayload>(token),
      TOKEN_TYPE.refresh,
    );
    if (!payload) throw new UnauthorizedException(SESSION_EXPIRED);

    return this.issueTokens(payload.sub);
  }

  /**
   * Session info for the access token in use.
   * @param payload - JWT payload attached by JwtAuthGuard
   * @param activeGuildId - The request's active Guild, as JwtAuthGuard settled it
   * @returns Discord ID, role, the character bound to the account and its Guilds
   * @throws UnauthorizedException when the account is no longer valid
   */
  async me(payload: JwtPayload, activeGuildId: GuildId): Promise<SessionUser> {
    return this.describeSession(payload.sub, activeGuildId);
  }

  /** Discord Application config read from env. */
  private get discordConfig(): DiscordConfig {
    return {
      clientId: this.config.get('DISCORD_CLIENT_ID', { infer: true }),
      clientSecret: this.config.get('DISCORD_CLIENT_SECRET', { infer: true }),
      redirectUri: this.config.get('DISCORD_REDIRECT_URI', { infer: true }),
    };
  }

  /** Frontend origin, used for every redirect URL returned. */
  private get webOrigin(): string {
    return this.config.get('WEB_ORIGIN', { infer: true });
  }

  /**
   * Verify the `state` token and read the return path out of it.
   * @param value - The state value Discord echoed back
   * @returns The sanitised return path, or null when the state is unusable
   */
  private async readState(value: string): Promise<{ redirect: string } | null> {
    const payload = await this.jwt
      .verifyAsync<{ type?: string; redirect?: string }>(value)
      .catch(() => null);

    if (payload?.type !== TOKEN_TYPE.oauthState) return null;

    return { redirect: safeRedirect(payload.redirect) };
  }

  /**
   * Record the profile and class a sign-in just read onto the member row.
   * @param member - The member signing in
   * @param profile - The Discord profile
   * @param guildClass - The class a single class role stands for; null keeps the stored one
   * @returns A promise resolving once written
   */
  private touchLogin(
    member: GuildMemberRow,
    profile: DiscordProfile,
    guildClass: GuildClass | null,
  ): Promise<void> {
    return this.characters.touchLogin(
      member.id,
      profile.username,
      profile.avatar,
      this.clock.now(),
      guildClass,
    );
  }

  /**
   * The web callback URL carrying a fresh exchange code.
   * @param discordId - The signed-in Discord ID
   * @param redirect - Path the user was heading to
   * @returns The absolute redirect URL
   */
  private async exchangeUrl(
    discordId: string,
    redirect: string,
  ): Promise<string> {
    const code = await this.issueExchangeCode(discordId);

    return webUrl(this.webOrigin, CALLBACK_PATH, { exchange: code, redirect });
  }

  /**
   * Park a first sign-in until the player confirms their name, and send them to that step.
   * A new registration replaces any older one of the same Discord ID, so only the latest link works.
   * @param profile - The Discord profile
   * @param registration - The Guild and prefills `resolveMembership` settled
   * @param redirect - Path the user was heading to
   * @returns The absolute URL of the "Hoàn tất hồ sơ" page
   */
  private async startRegistration(
    profile: DiscordProfile,
    registration: Extract<Membership, { kind: 'register' }>,
    redirect: string,
  ): Promise<string> {
    const now = this.clock.now();
    const token = randomBytes(32).toString('base64url');

    // Same sweep-on-write as `exchange`: the table holds a handful of rows at most.
    await this.prisma.pendingRegistration.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: now } }, { discordId: profile.id }],
      },
    });
    await this.prisma.pendingRegistration.create({
      data: {
        id: token,
        discordId: profile.id,
        guildId: registration.guildId,
        discordUsername: profile.username,
        discordAvatar: profile.avatar,
        suggestedName: registration.suggestedName,
        suggestedClass: registration.suggestedClass,
        expiresAt: new Date(now.getTime() + PENDING_REGISTRATION_TTL_MS),
      },
    });

    return webUrl(this.webOrigin, REGISTER_PATH, { token, redirect });
  }

  /**
   * Write a fresh exchange code for the authenticated Discord ID.
   * @param discordId - Discord ID that passed the membership check
   * @returns The random code to attach to the URL sent back to the web app
   */
  private async issueExchangeCode(discordId: string): Promise<string> {
    const id = randomBytes(32).toString('base64url');

    await this.prisma.authExchange.create({
      data: {
        id,
        discordId,
        expiresAt: new Date(this.clock.now().getTime() + EXCHANGE_TTL_MS),
      },
    });

    return id;
  }

  /**
   * Build session info from a Discord ID.
   * @param discordId - Discord ID of the signing-in user
   * @param requestedGuildId - The Guild a request asked for; absent at sign-in and refresh, where the
   * session starts in the user's own Guild
   * @returns Contract-verified session info
   * @throws UnauthorizedException when the person left the guild and is not a rescue admin
   */
  private async describeSession(
    discordId: string,
    requestedGuildId?: GuildId,
  ): Promise<SessionUser> {
    const identity = await this.actors.resolve(discordId);
    if (!identity) throw new UnauthorizedException(SESSION_EXPIRED);

    const { member, role, grants } = identity;
    const guilds = await this.guilds.list();
    const homeGuildId = member?.guildId ?? null;
    const activeGuildId = resolveActiveGuild(
      { role, homeGuildId },
      requestedGuildId,
      guilds.map((guild) => guild.id),
    );

    // `resolve` hands back the whole row, so the session is built from the one read that already
    // happened rather than a second lookup by id.
    return verifyResponse(sessionUserSchema, {
      discordId,
      discordUsername: member?.discordUsername ?? null,
      discordAvatar: member?.discordAvatar ?? null,
      role,
      ...grants,
      character: member ? toCharacter(member) : null,
      homeGuild: homeGuildId === null ? null : guildOf(guilds, homeGuildId),
      activeGuild: guildOf(guilds, activeGuildId),
      // Only an Admin picks a Guild, so only an Admin needs the list.
      guilds: role === GuildRole.ADMIN ? guilds : [],
    } satisfies SessionUser);
  }

  /**
   * Sign a token pair for a Discord ID.
   * @param discordId - The authenticated Discord ID
   * @returns The token pair with its session info
   */
  private async issueTokens(discordId: string): Promise<AuthTokens> {
    const user = await this.describeSession(discordId);
    const base = { sub: discordId, role: user.role } as const;

    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(
        { ...base, type: TOKEN_TYPE.access } satisfies JwtPayload,
        {
          expiresIn: ACCESS_TOKEN_TTL,
        },
      ),
      this.jwt.signAsync(
        { ...base, type: TOKEN_TYPE.refresh } satisfies JwtPayload,
        {
          expiresIn: REFRESH_TOKEN_TTL,
        },
      ),
    ]);

    return { accessToken, refreshToken, user };
  }

  /**
   * The login page URL carrying an error code.
   * @param error - An error code from the AUTH_ERROR table
   * @param redirect - Path the user was heading to, to retry after login
   * @returns The absolute redirect URL
   */
  private errorUrl(error: string, redirect: string): string {
    return webUrl(this.webOrigin, LOGIN_PATH, { error, redirect });
  }
}

/**
 * The member row a verdict that needs one was made from.
 * @param member - The row the sign-in looked up
 * @returns The row
 * @throws Error when there is none: `resolveMembership` only answers `admin` or `member` for an
 * existing member, so reaching this means the two disagree
 */
function existingOf(member: GuildMemberRow | null): GuildMemberRow {
  if (!member)
    throw new Error('Phân giải đăng nhập cần thành viên nhưng không có.');

  return member;
}

/**
 * The Guild with this id.
 * @param guilds - Every Guild
 * @param id - A Guild id read from a member row or settled by `resolveActiveGuild`
 * @returns The Guild
 * @throws Error when no Guild has this id: the foreign key and `resolveActiveGuild` both rule it out,
 * so reaching it means the Guild table is broken
 */
function guildOf(guilds: readonly GuildSummary[], id: GuildId): GuildSummary {
  const guild = guilds.find((candidate) => candidate.id === id);
  if (!guild) throw new Error(`Không có bang "${id}" trong bảng Guild.`);

  return guild;
}

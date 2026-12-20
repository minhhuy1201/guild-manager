import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

import { GUILD_HEADER } from '@guild/shared/schemas';

import { resolveActiveGuild } from '../auth/active-guild';
import { ActorLookup } from '../auth/actor-lookup';
import { GuildDirectory } from '../auth/guild-directory';
import { readBearerToken } from '../auth/read-bearer-token';
import {
  TOKEN_TYPE,
  type GuildScopedActor,
  type JwtPayload,
} from '../constants/auth.constant';

/** A request past this guard carries the user info. */
export interface AuthenticatedRequest extends Request {
  /** Payload of the verified access token, with a Manager's Grants and the active Guild */
  user?: GuildScopedActor;
}

/**
 * Rejects requests without a valid access token in `Authorization: Bearer <token>`.
 * On success the payload is attached to `request.user` for `@CurrentUser()` to read. The role and
 * Grants are read from the database on every request, whatever role the token carries, and replace
 * the token's role: a promotion, a demotion or a changed Grant bites at the next request instead of
 * at the token's expiry. It is one indexed lookup by Discord ID.
 *
 * It also settles the request's active Guild (`resolveActiveGuild`), read by `@CurrentGuild()`.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly actors: ActorLookup,
    private readonly guilds: GuildDirectory,
  ) {}

  /**
   * Check the request's access token.
   * @param context - Execution context, used to get the Express request
   * @returns true when the token is valid
   * @throws UnauthorizedException when the token is missing, invalid/expired, or not an access token
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    const payload = await readBearerToken(
      request.headers.authorization,
      (token) => this.jwt.verifyAsync<JwtPayload>(token),
      TOKEN_TYPE.access,
    );

    // One sentence for every case: to a user, a missing and a malformed token lead to the same
    // action; to a prober, telling the two apart is free information.
    if (!payload) throw new UnauthorizedException('Bạn cần đăng nhập.');

    const actor = await this.actors.current(payload.sub);
    const guildId = resolveActiveGuild(
      actor,
      // Node joins a repeated custom header into one string; `toString` covers the typed array case.
      request.headers[GUILD_HEADER]?.toString(),
      await this.guilds.ids(),
    );

    request.user = { ...payload, ...actor, guildId };
    return true;
  }
}

import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { GuildId } from '@guild/shared/schemas';

import type { AuthenticatedRequest } from '../guards/jwt-auth.guard';

/**
 * Pulls the request's active Guild into a handler parameter: an Admin's pick, everyone else's own
 * Guild, as `JwtAuthGuard` settled it. Only for routes behind `JwtAuthGuard`.
 */
export const CurrentGuild = createParamDecorator(
  /**
   * Read `request.user.guildId` set by JwtAuthGuard.
   * @param _data - Decorator argument (unused)
   * @param context - Execution context of the request
   * @returns The active Guild id
   * @throws Error when JwtAuthGuard did not run first
   */
  (_data: unknown, context: ExecutionContext): GuildId => {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;

    if (!user) throw new Error('@CurrentGuild() needs JwtAuthGuard.');

    return user.guildId;
  },
);

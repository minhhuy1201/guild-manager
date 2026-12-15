import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { GuildRole } from '@guild/shared/enums';

import type { AuthenticatedRequest } from '../guards/jwt-auth.guard';

/** The signed-in current member: their Character id and today's role. */
export interface CurrentMember {
  memberId: string;
  role: GuildRole;
}

/**
 * Pulls the current member into a handler parameter.
 * Only for routes behind `JwtAuthGuard` and `MemberGuard`, which guarantee a member row.
 */
export const CurrentMember = createParamDecorator(
  /**
   * Read `request.user` set by JwtAuthGuard and vetted by MemberGuard.
   * @param _data - Decorator argument (unused)
   * @param context - Execution context of the request
   * @returns The member's id and role
   * @throws Error when MemberGuard did not run first
   */
  (_data: unknown, context: ExecutionContext): CurrentMember => {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;

    if (!user?.memberId) {
      throw new Error('@CurrentMember() needs JwtAuthGuard and MemberGuard.');
    }

    return { memberId: user.memberId, role: user.role };
  },
);

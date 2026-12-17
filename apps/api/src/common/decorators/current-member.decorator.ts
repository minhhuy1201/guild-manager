import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Capability, GuildRole } from '@guild/shared/enums';

import type { AuthenticatedRequest } from '../guards/jwt-auth.guard';

/**
 * The signed-in current member: their Character id, today's role and their Grants.
 * Matches the shared `Actor` shape, so `can(member, ...)` takes it as is.
 */
export interface CurrentMember {
  memberId: string;
  role: GuildRole;
  /** Read on this very request, so a revoked Grant stops at the next request */
  capabilities: readonly Capability[];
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
   * @returns The member's id, role and Capabilities
   * @throws Error when MemberGuard did not run first
   */
  (_data: unknown, context: ExecutionContext): CurrentMember => {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;

    if (!user?.memberId) {
      throw new Error('@CurrentMember() needs JwtAuthGuard and MemberGuard.');
    }

    return {
      memberId: user.memberId,
      role: user.role,
      capabilities: user.capabilities,
    };
  },
);

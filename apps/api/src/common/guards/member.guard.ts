import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

import type { AuthenticatedRequest } from './jwt-auth.guard';

/**
 * Rejects callers who hold no member row: someone who left the guild with an access token still in
 * date, or a rescue admin who was never assigned a character.
 *
 * Always sits **after** `JwtAuthGuard` (`@UseGuards(JwtAuthGuard, MemberGuard)`): it only reads the
 * `request.user` that guard set.
 */
@Injectable()
export class MemberGuard implements CanActivate {
  /**
   * Check the caller has a member row.
   * @param context - Execution context, used to get the Express request
   * @returns true when the caller is a current member
   * @throws ForbiddenException when the caller has no member row or never went through JwtAuthGuard
   */
  canActivate(context: ExecutionContext): boolean {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;

    if (!user?.memberId) {
      throw new ForbiddenException(
        'Chỉ thành viên hiện tại của guild mới dùng được chức năng này.',
      );
    }

    return true;
  }
}

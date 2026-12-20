import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuditResult, GuildRole } from '@guild/shared/enums';
import { Observable, mergeMap } from 'rxjs';

import {
  AUDIT_FEDERATION_METADATA,
  AUDIT_SELF_SERVICE_METADATA,
  type SelfServiceTarget,
} from './audit.decorators';
import { AuditSink } from './audit-sink';
import { entryOfRequest, type AuditedRequest } from './request-entry';

/** The methods that change something. */
const WRITE_METHODS: ReadonlySet<string> = new Set([
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
]);

/** The roles whose writes are audited; a Member's own actions are not management. */
const AUDITED_ROLES: ReadonlySet<GuildRole> = new Set([
  GuildRole.ADMIN,
  GuildRole.GUILD_LEADER,
  GuildRole.MANAGER,
]);

/**
 * Records every write that succeeded when an Admin, Guild Leader or Manager made it, so a new
 * feature is logged without anyone remembering to. A refusal never reaches it (a guard rejects
 * before any interceptor runs): `AllExceptionsFilter` records those.
 *
 * A route marked `@AuditSelfService()` is skipped while the caller acts on themselves.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly audit: AuditSink,
    private readonly reflector: Reflector,
  ) {}

  /**
   * Write the entry once the handler succeeded, before the response leaves.
   * @param context - Execution context
   * @param next - Next handler in the chain
   * @returns The handler's own stream, delayed until the entry is written
   */
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const request = context.switchToHttp().getRequest<AuditedRequest>();
    if (!WRITE_METHODS.has(request.method)) return next.handle();

    return next.handle().pipe(
      mergeMap(async (value: unknown) => {
        await this.record(context, request);

        return value;
      }),
    );
  }

  /**
   * Record the request unless its caller is not audited or is acting on themselves.
   * @param context - Execution context, for the route's metadata
   * @param request - The request
   */
  private async record(
    context: ExecutionContext,
    request: AuditedRequest,
  ): Promise<void> {
    const { user } = request;
    if (!user || !AUDITED_ROLES.has(user.role)) return;

    const selfTarget = this.reflector.get<SelfServiceTarget | undefined>(
      AUDIT_SELF_SERVICE_METADATA,
      context.getHandler(),
    );
    if (selfTarget) {
      const target = selfTarget(request);
      if (target === undefined || target === user.memberId) return;
    }

    const isFederation =
      this.reflector.get<boolean | undefined>(
        AUDIT_FEDERATION_METADATA,
        context.getHandler(),
      ) === true;
    const entry = entryOfRequest(request, AuditResult.SUCCESS, isFederation);
    if (entry) await this.audit.record(entry);
  }
}

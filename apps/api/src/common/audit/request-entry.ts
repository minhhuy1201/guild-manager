import { AuditSource, type AuditResult } from '@guild/shared/enums';
import type { MemberChange } from '@guild/shared/schemas';

import type { AuthenticatedRequest } from '../guards/jwt-auth.guard';
import type { AuditEntryInput } from './audit-sink';

/** A request a controller may attach the before and after of a member change to. */
export interface AuditedRequest extends AuthenticatedRequest {
  auditChange?: MemberChange;
  /** The member a self-service route found it acted on, for a route whose body does not name one. */
  auditTargetId?: string;
}

/**
 * The route a request matched, as written in the controller (`/api/characters/:id`).
 * @param request - The request
 * @returns The route pattern, or the concrete path when none matched
 */
function routeOf(request: AuthenticatedRequest): string {
  const route: unknown = request.route;
  const path =
    typeof route === 'object' && route !== null
      ? (route as { path?: unknown }).path
      : undefined;

  return typeof path === 'string' ? path : request.path;
}

/**
 * Build the entry of an HTTP request made by a signed-in user.
 * @param request - The request; its `user` must be set
 * @param result - How the request ended
 * @param isFederation - Whether the action belongs to no single Guild
 * @returns The entry, or null when nobody is signed in
 */
export function entryOfRequest(
  request: AuditedRequest,
  result: AuditResult,
  isFederation = false,
): AuditEntryInput | null {
  const { user } = request;
  if (!user) return null;

  const id: unknown = request.params.id;

  return {
    actor: {
      discordId: user.sub,
      role: user.role,
      memberId: user.memberId ?? null,
    },
    guildId: isFederation ? null : user.guildId,
    source: AuditSource.WEB,
    action: `${request.method} ${routeOf(request)}`,
    targetId: typeof id === 'string' ? id : null,
    payload: request.body as unknown,
    change: request.auditChange,
    result,
  };
}

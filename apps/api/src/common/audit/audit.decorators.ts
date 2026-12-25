import { SetMetadata, type CustomDecorator } from '@nestjs/common';
import type { Request } from 'express';

import type { AuditedRequest } from './request-entry';

/** Metadata key `AuditInterceptor` reads a self-service route's target resolver from. */
export const AUDIT_SELF_SERVICE_METADATA = 'auditSelfService';

/** Metadata key marking a route whose entry belongs to no single Guild. */
export const AUDIT_FEDERATION_METADATA = 'auditFederation';

/**
 * Reads, from the request, the member a self-service write acts on.
 * @returns The member id, or undefined when the route always acts on the caller
 */
export type SelfServiceTarget = (request: Request) => string | undefined;

/**
 * The target of a request whose body names a member in `characterId`.
 * @param request - The request
 * @returns The member id, or undefined when the body names none
 */
export const characterIdOf: SelfServiceTarget = (request) => {
  const body: unknown = request.body;
  const id =
    typeof body === 'object' && body !== null
      ? (body as { characterId?: unknown }).characterId
      : undefined;

  return typeof id === 'string' ? id : undefined;
};

/**
 * The target of a request whose route names a member in `:id`.
 * @param request - The request
 * @returns The member id
 */
export const paramIdOf: SelfServiceTarget = (request) => {
  const { id } = request.params;

  return typeof id === 'string' ? id : undefined;
};

/**
 * The target of a request whose handler reported the member it acted on (`auditTargetId`), for a
 * route that names the record rather than the member. Nothing reported means the handler did not
 * get that far, and the interceptor treats the call as the caller's own.
 * @param request - The request
 * @returns The member id the handler reported, or undefined
 */
export const reportedTargetOf: SelfServiceTarget = (request) =>
  (request as AuditedRequest).auditTargetId;

/**
 * Marks a route a member uses on themselves (their own attendance, leave, Auto-attend, POV). The
 * interceptor skips it, unless the resolver names someone other than the caller.
 * @param target - Which member the request acts on; omit when it is always the caller
 * @returns The decorator
 */
export const AuditSelfService = (
  target?: SelfServiceTarget,
): CustomDecorator<string> =>
  SetMetadata(AUDIT_SELF_SERVICE_METADATA, target ?? (() => undefined));

/**
 * Marks a route that acts on the whole Federation: its entry carries no Guild.
 * @returns The decorator
 */
export const AuditFederation = (): CustomDecorator<string> =>
  SetMetadata(AUDIT_FEDERATION_METADATA, true);

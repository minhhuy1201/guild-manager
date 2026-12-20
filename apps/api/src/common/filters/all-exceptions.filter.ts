import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { AuditResult } from '@guild/shared/enums';
import type { Response } from 'express';

import type { AuditSink } from '../audit/audit-sink';
import { entryOfRequest, type AuditedRequest } from '../audit/request-entry';
import type { Clock } from '../clock/clock';
import { REQUEST_ID_HEADER } from '../constants/http.constant';

/**
 * What body-parser tags the error with when a request exceeds the configured limit. It throws a
 * plain `Error`, not an `HttpException`, so without this the filter would read it as an unknown
 * fault and answer 500 — a server error for what is squarely the caller's.
 */
const PAYLOAD_TOO_LARGE_TYPE = 'entity.too.large';

/** Shown when the request body exceeds `JSON_BODY_LIMIT`. */
const PAYLOAD_TOO_LARGE_MESSAGE =
  'Ảnh gửi lên quá nặng. Thử lại với ít trận hơn, hoặc báo ADMIN.';

/** At and above this status the error is server-side — log it with a stack. */
const SERVER_ERROR_STATUS: number = HttpStatus.INTERNAL_SERVER_ERROR;

/** The status of a refusal for lack of permission, the one the audit log records. */
const FORBIDDEN_STATUS: number = HttpStatus.FORBIDDEN;

/** The uniform error body every endpoint returns on an exception. */
export interface ErrorResponseBody {
  statusCode: number;
  message: string;
  /** Validation details when present — produced by ZodValidationPipe. */
  errors?: unknown;
  path: string;
  requestId: string;
  timestamp: string;
}

/**
 * Catches every unhandled exception and normalises it into one response shape, so the frontend
 * reads errors in a single place.
 *
 * It is also the only place a failed request gets logged — `LoggingInterceptor` covers the success
 * path and never runs when a guard rejects the request.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  /**
   * @param clock - The app's single source of time; the filter is built by hand in `main.ts`, so
   * the instance is passed in rather than injected
   * @param audit - Where a refusal for lack of permission is recorded
   */
  constructor(
    private readonly clock: Clock,
    private readonly audit: AuditSink,
  ) {}

  /**
   * Turn an exception into the uniform HTTP response. A 403 for a signed-in caller is recorded
   * first: the guard that refused ran before any interceptor, so this is the only place that sees it.
   * @param exception - Any exception Nest caught
   * @param host - Execution context, used to get the Express request/response
   */
  async catch(exception: unknown, host: ArgumentsHost): Promise<void> {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<AuditedRequest>();
    const response = ctx.getResponse<Response>();

    const status = statusOf(exception);

    const body: ErrorResponseBody = {
      statusCode: status,
      ...describeException(exception),
      path: request.url,
      requestId: String(request.headers[REQUEST_ID_HEADER] ?? ''),
      timestamp: this.clock.now().toISOString(),
    };

    const line = `${request.method} ${request.url} -> ${status} [${body.requestId}]`;

    if (status >= SERVER_ERROR_STATUS) {
      this.logger.error(
        line,
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else {
      // A guard rejects before any interceptor runs, so without this line a 401 or 403 leaves no
      // trace anywhere. 4xx is the caller's mistake: one line, no stack.
      this.logger.warn(line);
    }

    if (status === FORBIDDEN_STATUS) {
      // Signed in, then refused for lack of permission: a 401, a validation error (400) and a fault
      // (500) are not attempts beyond someone's power.
      const entry = entryOfRequest(request, AuditResult.DENIED);
      if (entry) await this.audit.record(entry);
    }

    response.status(status).json(body);
  }
}

/**
 * Whether an exception is body-parser refusing an oversized request.
 * @param exception - Exception to test
 * @returns True when body-parser rejected the request for its size
 */
function isPayloadTooLarge(exception: unknown): boolean {
  return (
    exception instanceof Error &&
    (exception as { type?: unknown }).type === PAYLOAD_TOO_LARGE_TYPE
  );
}

/**
 * The HTTP status an exception answers with.
 * Exported so `__tests__` can exercise each branch without faking an `ArgumentsHost`.
 * @param exception - Exception to map
 * @returns Its own status for an `HttpException`, 413 for an oversized body, 500 otherwise
 */
export function statusOf(exception: unknown): number {
  if (exception instanceof HttpException) return exception.getStatus();
  if (isPayloadTooLarge(exception)) return HttpStatus.PAYLOAD_TOO_LARGE;

  return HttpStatus.INTERNAL_SERVER_ERROR;
}

/**
 * Extract the message and error details from an exception.
 * Exported so `__tests__` can exercise each branch directly instead of faking an `ArgumentsHost`.
 * @param exception - Exception to describe
 * @returns A displayable message, plus `errors` for multi-field validation failures
 */
export function describeException(exception: unknown): {
  message: string;
  errors?: unknown;
} {
  if (isPayloadTooLarge(exception)) {
    return { message: PAYLOAD_TOO_LARGE_MESSAGE };
  }

  if (!(exception instanceof HttpException)) {
    return { message: 'Lỗi hệ thống, vui lòng thử lại sau.' };
  }

  const payload = exception.getResponse();

  if (typeof payload === 'string') {
    return { message: payload };
  }

  const { message, errors } = payload as {
    message?: unknown;
    errors?: unknown;
  };

  return {
    message:
      // A Zod failure carries "Validation failed" as its message and the sentences a user should
      // read inside `errors` — every schema in `@guild/shared` writes those in Vietnamese, so they
      // are what the screen shows.
      issueMessages(errors) ??
      (Array.isArray(message)
        ? message.join(', ')
        : typeof message === 'string'
          ? message
          : exception.message),
    errors,
  };
}

/**
 * The messages of a Zod issue list, as one sentence.
 * @param errors - The `errors` field of an exception payload
 * @returns The joined messages, or null when `errors` is not an issue list
 */
function issueMessages(errors: unknown): string | null {
  if (!Array.isArray(errors)) {
    return null;
  }

  const messages = (errors as unknown[])
    .map((issue): string | null => {
      if (typeof issue !== 'object' || issue === null) {
        return null;
      }

      const { message } = issue as { message?: unknown };

      return typeof message === 'string' ? message : null;
    })
    .filter((text): text is string => text !== null);

  // Duplicates happen when one limit fails on several fields at once; one sentence per rule reads
  // better than the same line three times.
  const unique = [...new Set(messages)];

  return unique.length > 0 ? unique.join(' ') : null;
}

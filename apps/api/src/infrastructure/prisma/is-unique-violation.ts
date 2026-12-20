/** Prisma error code for a unique constraint violation. */
const UNIQUE_VIOLATION = 'P2002';

/**
 * Whether this error is a Prisma unique constraint violation.
 * @param error - The caught error
 * @returns true for P2002
 */
export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === UNIQUE_VIOLATION
  );
}

/** Prisma error code for "the row to update or delete does not exist". */
const RECORD_NOT_FOUND = 'P2025';

/**
 * Whether this error is Prisma's "the row to update does not exist".
 * @param error - The caught error
 * @returns true for P2025
 */
export function isRecordNotFound(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === RECORD_NOT_FOUND
  );
}

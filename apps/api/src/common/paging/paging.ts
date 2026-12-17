import type { PageQuery, Paged } from '@guild/shared/schemas';

/**
 * The Prisma `skip` / `take` that read one page.
 * @param query - The page and its size
 * @returns The rows to skip and the rows to take
 */
export function pageArgs(query: PageQuery): { skip: number; take: number } {
  return { skip: (query.page - 1) * query.pageSize, take: query.pageSize };
}

/**
 * Wrap one page of rows. A page past the last one is not an error: it has no rows and the real total.
 * @param items - The rows of the page
 * @param total - Rows after filtering, before paging
 * @param query - The page and its size
 * @returns The page
 */
export function toPage<T>(
  items: T[],
  total: number,
  query: PageQuery,
): Paged<T> {
  return { items, total, page: query.page, pageSize: query.pageSize };
}

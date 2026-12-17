import { z } from "zod";

/** The page sizes a paged list offers. The API rejects any other, so the web picker reads this. */
export const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];

export const DEFAULT_PAGE_SIZE: PageSize = 10;

/**
 * The query of every server-paged list. Defaults are filled here, at the boundary, so nothing
 * downstream writes `?? 1`. Values arrive as query-string text, hence the coercion.
 */
export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().pipe(z.literal(PAGE_SIZE_OPTIONS)).default(DEFAULT_PAGE_SIZE),
});

export type PageQuery = z.infer<typeof pageQuerySchema>;

/**
 * The response shape of one page of `item`. `total` counts the rows after filtering and before
 * paging; the client derives the page count from it.
 * @param item - Schema of one row
 * @returns The page schema
 */
export function pagedSchema<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    total: z.number().int().min(0),
    page: z.number().int().min(1),
    pageSize: z.number().int(),
  });
}

/** One page of rows, as `pagedSchema` describes it. */
export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  keepPreviousData,
  useQuery,
  type QueryKey,
  type UseQueryResult,
} from "@tanstack/react-query";
import type { PageQuery, Paged } from "@guild/shared/schemas";

import {
  defaultFilters,
  isPagedQueryFiltered,
  pagedHref,
  type PagedQuerySchema,
  readPagedQuery,
} from "@/lib/paged-query";

/** What `TablePaginationBar` takes from a paged list, minus its labels. */
export interface PagedListPagination {
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

/** The fields of a query that narrow the list, as opposed to paging it. */
export type PagedListFilters<TQuery extends PageQuery> = Partial<Omit<TQuery, keyof PageQuery>>;

export interface PagedList<TQuery extends PageQuery, TItem> {
  /** The query read from the address, each wrong field at its default. */
  query: TQuery;
  /** Change some filters and go back to the first page. */
  setFilters: (patch: PagedListFilters<TQuery>) => void;
  /** Put every filter back to its default in one address write; the page size stays. */
  clearFilters: () => void;
  /** Whether any filter differs from its default. */
  isFiltered: boolean;
  /** An empty page while rows exist: a stale link or a deleted last row, about to move to the last page. */
  isPastEnd: boolean;
  /** Spread into `TablePaginationBar`. */
  pagination: PagedListPagination;
  /** The page; the previous one stays as placeholder while the next loads. */
  result: UseQueryResult<Paged<TItem>>;
}

interface UsePagedListOptions<TQuery extends PageQuery, TItem> {
  /** The list's query schema from `@guild/shared/schemas`. */
  schema: PagedQuerySchema<TQuery>;
  /** The query key of one page; keep it under the feature's prefix so writes still refresh it. */
  queryKey: (query: TQuery) => QueryKey;
  /** Fetch one page. */
  fetchPage: (query: TQuery) => Promise<Paged<TItem>>;
}

/**
 * A server-paged list whose page and size live in the address, so a reload, Back from a row's page
 * or a shared link opens the same page. Every change replaces the history entry: Back leaves the
 * screen rather than stepping through each page pressed. A page past the last one (a stale link, or
 * the last row of the last page deleted) moves to the last page that has rows.
 * @param options - schema, queryKey, fetchPage
 * @returns The query, the pagination bar's props and the page result
 */
export function usePagedList<TQuery extends PageQuery, TItem>({
  schema,
  queryKey,
  fetchPage,
}: UsePagedListOptions<TQuery, TItem>): PagedList<TQuery, TItem> {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const query = readPagedQuery(schema, searchParams);
  const result = useQuery({
    queryKey: queryKey(query),
    queryFn: () => fetchPage(query),
    placeholderData: keepPreviousData,
  });

  /**
   * The address showing another query, keeping parameters the list does not own.
   * @param next - The query to show
   * @returns The path with its search string; the bare path for the default view
   */
  function hrefOf(next: TQuery): string {
    return pagedHref(pathname, schema, next, new URLSearchParams(searchParams));
  }

  /**
   * Rewrite the address with another query.
   * @param next - The query to show
   */
  function replaceQuery(next: TQuery) {
    router.replace(hrefOf(next), { scroll: false });
  }

  const total = result.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize));
  const isPastLastPage =
    result.data !== undefined &&
    !result.isPlaceholderData &&
    result.data.items.length === 0 &&
    query.page > pageCount;
  const lastPageHref = isPastLastPage ? hrefOf({ ...query, page: pageCount }) : null;

  useEffect(() => {
    if (lastPageHref === null) return;
    router.replace(lastPageHref, { scroll: false });
  }, [lastPageHref, router]);

  return {
    query,
    setFilters: (patch) => replaceQuery({ ...query, ...patch, page: 1 }),
    clearFilters: () => replaceQuery({ ...query, ...defaultFilters(schema), page: 1 }),
    isFiltered: isPagedQueryFiltered(schema, query),
    isPastEnd: result.data !== undefined && result.data.items.length === 0 && result.data.total > 0,
    pagination: {
      page: query.page,
      pageCount,
      pageSize: query.pageSize,
      total,
      onPageChange: (page) => replaceQuery({ ...query, page }),
      // The picker offers only PAGE_SIZE_OPTIONS; a new size starts over from the first page.
      onPageSizeChange: (pageSize) =>
        replaceQuery({ ...query, page: 1, pageSize: pageSize as TQuery["pageSize"] }),
    },
    result,
  };
}

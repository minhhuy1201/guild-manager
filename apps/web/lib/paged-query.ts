/** One field of a paged list query, as its Zod schema exposes it. */
interface QueryFieldSchema {
  parse(input: unknown): unknown;
  safeParse(input: unknown): { success: true; data: unknown } | { success: false };
}

/**
 * A paged list query schema from `@guild/shared/schemas` (a Zod object). Typed by structure: the web
 * app reads the shared schemas but does not depend on Zod itself.
 */
export interface PagedQuerySchema<TQuery> {
  shape: Record<string, QueryFieldSchema>;
  parse(input: unknown): TQuery;
}

/**
 * The value a field takes when the address does not carry it. Every field of a paged list query
 * declares a default; one that does not throws here, loud, the first time the list renders.
 * @param field - The field's schema
 * @returns Its default
 */
function defaultOf(field: QueryFieldSchema): unknown {
  return field.parse(undefined);
}

/** The fields that page a list; every other field of a query is a filter. */
const PAGING_KEYS: ReadonlySet<string> = new Set(["page", "pageSize"]);

/**
 * The filter fields of a paged list query, each at the value its schema defaults to.
 * @param schema - The list's query schema
 * @returns The defaults of every field but `page` and `pageSize`
 */
export function defaultFilters<TQuery extends object>(
  schema: PagedQuerySchema<TQuery>
): Partial<TQuery> {
  const entries = Object.entries(schema.shape)
    .filter(([key]) => !PAGING_KEYS.has(key))
    .map(([key, field]) => [key, defaultOf(field)]);

  return Object.fromEntries(entries) as Partial<TQuery>;
}

/**
 * Whether any filter of the query differs from its default; the page and its size do not count.
 * @param schema - The list's query schema
 * @param query - The query to check
 * @returns true when at least one filter is narrowing the list
 */
export function isPagedQueryFiltered<TQuery extends object>(
  schema: PagedQuerySchema<TQuery>,
  query: TQuery
): boolean {
  const values = new Map<string, unknown>(Object.entries(query));

  return Object.entries(defaultFilters(schema)).some(
    ([key, fallback]) => !Object.is(values.get(key), fallback)
  );
}

/**
 * Read a paged list's query from the address, one field at a time. A field with a wrong value (an
 * old or hand-edited link) silently takes its own default; the other fields keep theirs.
 * @param schema - The list's query schema
 * @param params - The address's search params
 * @returns The query
 */
export function readPagedQuery<TQuery>(
  schema: PagedQuerySchema<TQuery>,
  params: URLSearchParams
): TQuery {
  const entries = Object.entries(schema.shape).map(([key, field]) => {
    const parsed = field.safeParse(params.get(key) ?? undefined);

    return [key, parsed.success ? parsed.data : defaultOf(field)];
  });

  // Each value is its field's parsed output, so the object is the schema's output. Not parsed again:
  // a field like `z.stringbool()` takes text in and would refuse its own boolean output.
  return Object.fromEntries(entries) as TQuery;
}

/**
 * Write a paged list's query into search params. A field holding its default is left out, so the
 * default view keeps a bare address; a parameter the list does not own (`view`) is kept.
 * @param schema - The list's query schema
 * @param query - The query to write
 * @param base - The current search params; not modified
 * @returns New search params
 */
export function writePagedQuery<TQuery extends object>(
  schema: PagedQuerySchema<TQuery>,
  query: TQuery,
  base: URLSearchParams
): URLSearchParams {
  const params = new URLSearchParams(base);
  const values = new Map<string, unknown>(Object.entries(query));

  for (const [key, field] of Object.entries(schema.shape)) {
    const value = values.get(key);

    if (Object.is(value, defaultOf(field))) {
      params.delete(key);
    } else {
      params.set(key, String(value));
    }
  }

  return params;
}

/**
 * A path with a list's query as its search string.
 * @param path - The path, without a search string
 * @param schema - The list's query schema
 * @param query - The query to write
 * @param base - The search params to keep; defaults to none
 * @returns The path, with `?` and the search string unless the query is the default view
 */
export function pagedHref<TQuery extends object>(
  path: string,
  schema: PagedQuerySchema<TQuery>,
  query: TQuery,
  base: URLSearchParams = new URLSearchParams()
): string {
  const search = writePagedQuery(schema, query, base).toString();

  return search ? `${path}?${search}` : path;
}

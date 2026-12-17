# Kiến trúc danh sách phân trang (sketch)

Spec: [`docs/specs/paged-list.md`](../../specs/paged-list.md) (approved 2026-12-17). Decisions after
approval: [`docs/decisions/paged-list.md`](../../decisions/paged-list.md).

Sketch này là hợp đồng cho các ticket trong thư mục này. Ticket nào đi lệch sketch thì phải báo lệch,
không được tự hấp thụ. Tên dưới đây là tên đề xuất; ticket được đổi tên nếu báo trong hand-back.

## Problem

Hai endpoint POV trả mảng trơn, web vẽ hết. Cần một contract phân trang dùng lại được cho danh sách
khác (tactic, đua mèo), lọc và cắt trang trong DB. Ràng buộc đã có:

- Module boundary của API: module khác chỉ import qua `*.public.ts`; bảng `BattleSession` thuộc
  `battle-sessions`. `PovService` hiện đọc ngày đã bắt đầu qua `BattleSessionsService.readStartedSessions`,
  và chỉ chạm `battleSession` qua `include` từ phía `pov`.
- Query string đi qua schema trong `packages/shared` bọc bằng `createZodDto` (`WeekStartQueryDto`).
- Web đã có `TablePaginationBar` (props `page`, `pageCount`, `pageSize`, `total`, `onPageChange`,
  `onPageSizeChange`) và tiền lệ ghi URL bằng `router.replace(href, { scroll: false })` (`settings-tabs`).
- Zod 4: `z.coerce.number()`, `z.stringbool()` đã kiểm chạy được trên bản trong repo.

## Usage (caller's view)

```ts
// packages/shared: một danh sách khai báo query của nó
export const povDaysQuerySchema = pageQuerySchema.extend({
  q: trimmedSearchSchema,              // "" = không lọc
  kind: sessionKindFilterSchema,       // "all" | "gw" | "scrim", mặc định "all"
  hasPov: z.stringbool().default(false),
});
export const povDaysPageSchema = pagedSchema(povDaySummarySchema);

// apps/api: controller chỉ nối DTO vào service
@Get('days')
days(@CurrentMember() m: CurrentMember, @Query() query: PovDaysQueryDto): Promise<PovDaysPage> {
  return this.povs.listDays(m, query);
}

// apps/api: PovService.listDays
const onlyIds = query.hasPov ? await this.sessionIdsWithPov(member) : null;
const { items, total } = await this.battleSessions.readStartedPage({
  ...pageArgs(query),                         // { skip, take }
  opponent: query.q || null,
  isGuildWar: toIsGuildWar(query.kind),       // null = cả hai
  onlyIds,
});
return toPage(items.map(withCount), total, query);

// apps/web: màn danh sách
const list = usePagedList({
  schema: povDaysQuerySchema,
  queryKey: povKeys.days,
  fetchPage: fromAction(fetchPovDays),
});
<PovDayFilters value={list.query} onChange={list.setFilters} onClear={list.clearFilters}
  isFiltered={list.isFiltered} />
<TablePaginationBar {...list.pagination} itemLabel="ngày đánh" pageSizeId="pov-days-page-size" />
```

## Shape

### `packages/shared`

```ts
// schemas/paged-list.schema.ts
export const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];
export const DEFAULT_PAGE_SIZE: PageSize = 10;

/** Query của mọi danh sách phân trang; mặc định gán ở đây, ở boundary. */
export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().pipe(z.union(PAGE_SIZE_OPTIONS.map(z.literal))).default(DEFAULT_PAGE_SIZE),
});
export type PageQuery = z.infer<typeof pageQuerySchema>;

/** Response của một trang. `total` = số dòng sau lọc, trước cắt trang. */
export function pagedSchema<T extends z.ZodType>(item: T) {
  return z.object({ items: z.array(item), total: z.number().int().min(0), page: z.number().int().min(1), pageSize: z.number().int() });
}
export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

// schemas/battle-session.schema.ts (hoặc pov.schema.ts)
export const sessionKindFilterSchema = z.enum(["all", "gw", "scrim"]).default("all");
export type SessionKindFilter = z.infer<typeof sessionKindFilterSchema>;

// schemas/pov.schema.ts
export const povDaysQuerySchema = pageQuerySchema.extend({ q, kind, hasPov });
export const povMineQuerySchema = pageQuerySchema.extend({ kind });
export type PovDaysQuery, PovMineQuery, PovDaysPage = Paged<PovDaySummary>, PovMinePage = Paged<PovRow>;
```

`q` là `z.string().trim().max(N).default("")` với `N` đặt tên thành hằng (không số ma thuật).

### `apps/api`

```ts
// common/paging.ts - phần chung, không biết gì về Prisma model cụ thể
export function pageArgs(query: PageQuery): { skip: number; take: number };
export function toPage<T>(items: T[], total: number, query: PageQuery): Paged<T>;

// battle-sessions: thêm vào BattleSessionsService (xuất qua .public.ts sẵn có)
export interface StartedPageFilter {
  skip: number; take: number;
  opponent: string | null;      // contains, mode insensitive
  isGuildWar: boolean | null;   // null = cả GW lẫn Scrim
  onlyIds: string[] | null;     // null = không giới hạn; [] = trang rỗng
}
readStartedPage(filter: StartedPageFilter): Promise<{ items: ScheduledSession[]; total: number }>;
// orderBy: [{ dateTime: 'desc' }, { id: 'desc' }]; findMany + count trong một $transaction

// pov
listDays(member: CurrentMember, query: PovDaysQuery): Promise<PovDaysPage>;
listMine(member: CurrentMember, query: PovMineQuery): Promise<PovMinePage>;
// listMine: where thêm battleSession: { isGuildWar } khi kind ≠ all; orderBy [{ submittedAt: 'desc' }, { id: 'desc' }]
// povCount: groupBy chỉ trên id của trang trả về
// dto/pov-days-query.dto.ts, dto/pov-mine-query.dto.ts: createZodDto
```

`readStartedSessions(since)` giữ nguyên: gợi ý trận của `/pov` còn dùng nó.

### `apps/web`

```ts
// lib/paged-query.ts - thuần, test trực tiếp
/** Đọc từng field; field sai thì về mặc định của field đó. */
export function readPagedQuery<S extends z.ZodObject>(schema: S, params: URLSearchParams): z.output<S>;
/** Ghi query thành search params, bỏ field đang bằng mặc định. Giữ nguyên param lạ (`view`). */
export function writePagedQuery<S extends z.ZodObject>(schema: S, query: z.output<S>, base: URLSearchParams): URLSearchParams;
/** true khi có field lọc (ngoài page/pageSize) khác mặc định. */
export function isPagedQueryFiltered<S extends z.ZodObject>(schema: S, query: z.output<S>): boolean;

// hooks/use-paged-list.ts
export interface PagedList<TQuery extends PageQuery, TItem> {
  query: TQuery;
  setFilters: (patch: Partial<Omit<TQuery, "page" | "pageSize">>) => void; // về trang 1
  clearFilters: () => void;                                                // về mặc định, giữ pageSize
  isFiltered: boolean;
  pagination: { page; pageCount; pageSize; total; onPageChange; onPageSizeChange };
  result: UseQueryResult<Paged<TItem>>;                                    // placeholderData: keepPreviousData
}
export function usePagedList<S extends z.ZodObject, TItem>(options: {
  schema: S;
  queryKey: (query: z.output<S>) => QueryKey;
  fetchPage: (query: z.output<S>) => Promise<Paged<TItem>>;
}): PagedList<z.output<S>, TItem>;
// trang vượt (items rỗng, total > 0) => replace sang ceil(total / pageSize)

// hooks/use-debounced-value.ts
export function useDebouncedValue<T>(value: T, delayMs: number): T;

// features/pov
povKeys.days(query: PovDaysQuery), povKeys.mine(query: PovMineQuery)  // prefix ["pov", "days"] giữ cho invalidate
fetchPovDays(query): ActionResult<PovDaysPage>; fetchMyPovs(query): ActionResult<PovMinePage>
// query string API dựng bằng writePagedQuery(schema, query, new URLSearchParams())
```

`PAGE_SIZE_OPTIONS` / `DEFAULT_PAGE_SIZE` trong `page-size-select.tsx` chuyển sang đọc từ shared; bảng
client-side (`useTablePagination`) dùng cùng hằng.

**Độ sâu.** Màn gọi một hook và nhận đúng props của thanh phân trang; việc đọc/ghi URL, debounce trang
vượt, giữ trang cũ khi tải đều ẩn sau đó. Phía API, phần chung chỉ là `pageArgs` / `toPage`: truy vấn
mỗi danh sách khác nhau, nên không có "repository phân trang" chung (per smallest-thing-that-works).

## Chosen candidate

**A - battle-sessions mở một đọc theo trang có giới hạn `onlyIds`.** `PovService` tự tính các ngày có
POV (đã có `groupBy` theo `battleSessionId`), rồi truyền danh sách id vào `readStartedPage`. Module lịch
đánh không biết POV tồn tại.

Lấy từ B: `listMine` lọc `kind` qua quan hệ `battleSession` ngay trên truy vấn `pov`, vì `pov` vốn đã
`include` quan hệ đó (`WITH_DAY`).

## Tradeoffs accepted

- Chấp nhận `hasPov` tốn thêm một truy vấn và truyền một mảng id (tối đa một id mỗi ngày có POV) để đổi
  lấy ranh giới module sạch.
- Chấp nhận `findMany` + `count` hai lệnh (trong một `$transaction`) thay vì window function, để giữ
  Prisma thuần.
- Chấp nhận URL là nơi giữ state, lệch rule Zustand; rule được sửa trong cùng PR.
- Chấp nhận đọc URL "lặng lẽ về mặc định" trên web nhưng server trả 400: hai boundary, hai đối tượng
  (người dán link vs client lỗi).

## Alternatives considered

- **B - `PovService` truy vấn thẳng `prisma.battleSession` với `povs: { some }`.** Một truy vấn, nhưng
  module `pov` đọc bảng của module khác; agent sau sẽ chép mẫu này. Thua vì phá ranh giới.
- **Mỗi feature tự viết hook URL riêng, chỉ dùng chung schema.** Bề mặt chung nhỏ hơn nhưng mỗi danh sách
  sau phải viết lại đọc/ghi URL, trang vượt, `keepPreviousData`. Thua vì user story 32.

## Open questions and risks

- `opponent contains insensitive` trên Postgres dùng `ILIKE`, không có index; với vài trăm ngày thì không
  đáng kể. Có cần index trigram không? Đề xuất: không.
- Hai `PovDaySummary` cùng `dateTime` hiếm (GW có id cố định theo tuần), nhưng khoá phụ `id` vẫn cần.

## Next implementation step

Viết `pageQuerySchema` / `pagedSchema`; test của chúng nằm ở `apps/api` (`packages/shared` không có test runner, tiền lệ `pov-submit.schema.spec.ts`).

# 01: Contract phân trang và "POV của tôi" phân trang ở server

Spec: [`docs/specs/paged-list.md`](../../specs/paged-list.md). Decision log: [`docs/decisions/paged-list.md`](../../decisions/paged-list.md) (entry mới nhất thắng spec) và entry 2026-12-17 trong [`docs/decisions/pov.md`](../../decisions/pov.md). Sketch: [`architecture.md`](architecture.md) là hợp đồng; lệch sketch thì báo trong hand-back. Rule: `.claude/rules/web/*`, `.claude/rules/api/module.md`, `.claude/rules/shared.md`.

**What to build:** Tab "Của tôi" trên màn POV hiện POV của tôi theo từng trang, có thanh phân trang sẵn có của app (10/20/50 mỗi trang, "x POV · trang a/b"). Server cắt trang trong DB và trả về một trang kèm tổng. Tab đang chọn, trang và cỡ trang nằm trên URL (`/pov?view=mine&page=2`), nên F5 và Back giữ nguyên chỗ. Ticket này dựng contract phân trang dùng chung (schema query và response trong shared, phần chung phía API, hook web đọc/ghi URL) để ticket sau và các danh sách khác dùng lại.

**Blocked by:** None (can start immediately)

**Model:** opus - đổi wire format của `/povs/mine` từ mảng sang trang, web là caller đang dùng nó

**Status:** done

- [ ] Shared có schema query phân trang (`page` ≥ 1 mặc định 1, `pageSize` chỉ 10/20/50 mặc định 10, mặc định gán trong schema), factory schema response `{ items, total, page, pageSize }`, và bộ cỡ trang + cỡ mặc định. Bộ chọn cỡ trang trên web và `useTablePagination` đọc hằng từ shared, không giữ bản riêng.
- [ ] Test schema (đặt ở `apps/api`, theo tiền lệ test schema shared đã có): nhận mặc định, từ chối trang 0, cỡ ngoài bộ, response thiếu `total`.
- [ ] `/povs/mine` nhận query phân trang qua DTO `createZodDto`, trả một trang `PovRow`, sắp `submittedAt` giảm dần rồi `id` giảm dần, cắt trang bằng `skip`/`take` + `count` trong DB. Trang vượt trả `items: []` kèm `total` thật. Query sai trả 400.
- [ ] Test `PovService` (Prisma giả, theo `pov.service.spec.ts`) và controller (theo `pov.controller.spec.ts`) cho các điều trên.
- [ ] Web có hàm thuần đọc/ghi query từ URL theo schema: đọc từng field, field sai về mặc định của field đó; ghi bỏ field bằng mặc định; giữ param lạ (`view`). Có test trực tiếp.
- [ ] Web có hook danh sách phân trang dùng chung trả `query`, props cho thanh phân trang, kết quả query; ghi URL bằng `router.replace` với `scroll: false`; đổi cỡ trang về trang 1; trang vượt (items rỗng, total > 0) thì `replace` sang trang cuối; giữ trang cũ khi tải trang mới (`keepPreviousData`), skeleton chỉ lần tải đầu.
- [ ] Query key "của tôi" chứa query, vẫn nằm dưới prefix `pov` nên xoá POV vẫn làm mới danh sách. Xoá POV cuối của trang cuối thì lùi về trang trước.
- [ ] Tab nằm trên URL dưới dạng `view=mine` (trống là "Tất cả"); đổi tab xoá trang và mọi param khác. Tab "Tất cả" vẫn chạy như cũ (ticket 02 mới đổi nó).
- [ ] Test màn danh sách (theo `pov-list-screen.test.tsx`, giả hook và `next/navigation`): đọc tab từ URL, đổi tab gọi `replace` với URL gọn, thanh phân trang luôn hiện ở tab "Của tôi".
- [ ] `pnpm --filter api test`, `pnpm --filter web test`, typecheck và lint của api, web, shared xanh.

# 02: Danh sách ngày đánh phân trang ở server

Spec: [`docs/specs/paged-list.md`](../../specs/paged-list.md). Decision log: [`docs/decisions/paged-list.md`](../../decisions/paged-list.md) (entry mới nhất thắng spec) và entry 2026-12-17 trong [`docs/decisions/pov.md`](../../decisions/pov.md). Sketch: [`architecture.md`](architecture.md) là hợp đồng; lệch sketch thì báo trong hand-back. Rule: `.claude/rules/web/*`, `.claude/rules/api/module.md`, `.claude/rules/shared.md`.

**What to build:** Tab "Tất cả" trên màn POV hiện các ngày đánh đã bắt đầu theo từng trang, mới nhất ở trên, cùng thanh phân trang như tab "Của tôi". Server chỉ đọc và đếm POV cho các ngày của trang đang xem. Trang và cỡ trang nằm trên URL.

**Blocked by:** 01

**Model:** opus - đổi wire format của `/povs/days` từ mảng sang trang

**Status:** done

- [ ] Module lịch đánh có thêm một đọc theo trang các ngày đã bắt đầu (qua public API của nó), nhận `skip`, `take`, `opponent`, `isGuildWar`, `onlyIds` như sketch (ticket này truyền `null` cho ba bộ lọc), trả `{ items, total }`, sắp `dateTime` giảm dần rồi `id` giảm dần, `findMany` + `count` trong một transaction. Đọc cũ cho gợi ý trận `/pov` giữ nguyên.
- [ ] `/povs/days` nhận query phân trang qua DTO, trả một trang `PovDaySummary`; `povCount` chỉ đếm cho id của trang trả về, vẫn theo quyền (member không tính POV ẩn). Trang vượt trả `items: []` kèm `total`. Query sai trả 400.
- [ ] Test service lịch đánh cho đọc theo trang (thứ tự, `skip`/`take`, `onlyIds: []` ra trang rỗng) và test `PovService`/controller cho `/povs/days`.
- [ ] Tab "Tất cả" dùng hook danh sách phân trang của ticket 01, có thanh phân trang luôn hiện, `itemLabel` "ngày đánh". Thẻ ngày đánh giữ nguyên hình thức hiện tại.
- [ ] Test màn danh sách: trang đọc từ URL, đổi trang gọi `replace`, trang vượt chuyển sang trang cuối.
- [ ] `pnpm --filter api test`, `pnpm --filter web test`, typecheck và lint xanh.

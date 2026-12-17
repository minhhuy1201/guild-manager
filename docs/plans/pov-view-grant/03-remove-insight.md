# 03: Bỏ Insight

Spec: [`docs/specs/pov-view-grant.md`](../../specs/pov-view-grant.md) · Sketch: [`architecture.md`](architecture.md) · Decision log: [`docs/decisions/pov-view-grant.md`](../../decisions/pov-view-grant.md) (tạo khi có quyết định đầu tiên)

**What to build:** Không còn Insight ở đâu: trang POV trên web không có nút Insight, tin POV mới trên Discord chỉ có nút "Xem POV", endpoint Insight không còn. Ai bấm nút Insight trên tin Discord cũ thì bot trả lời riêng "Insight đã bỏ." thay cho "This interaction failed". App vẫn ghi POV view mỗi lần mở được phép.

**Blocked by:** None (can start immediately)

**Model:** sonnet - xoá endpoint và kiểu dữ liệu xuyên shared, API, bot và web

**Status:** done

- [x] Xoá `GET /povs/:id/insight`, `PovService.insight`, các schema và type Insight trong `packages/shared`, hằng và hàm chỉ Insight dùng
- [x] Tin POV trên Discord chỉ còn nút link "Xem POV"; bỏ `encodePovInsightId`, giữ `decodePovInsightId`
- [x] Router tương tác: `custom_id` Insight cũ trả ephemeral `INSIGHT_REMOVED` ("Insight đã bỏ."); xoá phần dựng câu trả lời Insight và test của nó
- [x] Web: bỏ nút Insight, hook, query key và hàm gọi API của Insight
- [x] Mở POV vẫn ghi POV view (test service hiện có vẫn xanh)
- [x] Bảng endpoint trong README của `apps/api` bỏ dòng Insight nếu có
- [x] Typecheck và test `@guild/shared`, `api`, `web` xanh

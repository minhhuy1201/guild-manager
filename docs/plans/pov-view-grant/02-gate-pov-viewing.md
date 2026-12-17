# 02: Chặn xem POV theo Capability POV

Spec: [`docs/specs/pov-view-grant.md`](../../specs/pov-view-grant.md) · Sketch: [`architecture.md`](architecture.md) · Decision log: [`docs/decisions/pov-view-grant.md`](../../decisions/pov-view-grant.md) (tạo khi có quyết định đầu tiên)

**What to build:** Người không có Capability POV chỉ còn thấy và mở POV của chính mình; mở POV của người khác thì thấy "Bạn chưa được cấp quyền xem POV" kèm nút về "POV của tôi". Người có Capability POV (và Admin) thấy mọi ngày đánh, mọi POV kèm nhãn, mở link ở mọi trạng thái, ẩn và hiện lại POV, đúng như Admin trước đây.

**Blocked by:** 01

**Model:** sonnet - luật phân nhánh theo quyền và thêm một nhánh vào union trả về, trong phạm vi app

**Status:** done

- [x] Mọi chỗ `PovService` hỏi "có phải Admin" chuyển sang `can(member, Capability.POV)` (danh sách ngày, chi tiết ngày, số đếm, mở POV, ẩn và hiện lại)
- [x] Danh sách ngày, chi tiết ngày, ẩn và hiện lại: thiếu quyền thì `403` với `POV_NOT_GRANTED`, chặn trong service (sketch §4)
- [x] Mở POV: POV của người khác mà thiếu quyền trả `{ status: "NO_ACCESS" }`, không ghi POV view, không lộ trạng thái POV; POV của chính mình như cũ; có quyền thì nhận link ở mọi trạng thái và ghi POV view
- [x] `povOpenResultSchema` có nhánh `NO_ACCESS`; web có entry `NO_ACCESS` trong `CLOSED_VIEW`, nút về `/pov?view=mine`
- [x] `/pov`: thiếu quyền thì không có tab "Tất cả" và luôn mở "Của tôi", kể cả `?view=all`
- [x] Trang POV của một ngày: thiếu quyền thì chuyển về `/pov` (mẫu `can(await getActor(), ...)` như trang `/xep-team`)
- [x] Nút ẩn và nhãn trạng thái trên trang POV theo Capability POV, không theo role Admin
- [x] Test service POV cho ba loại người gọi (Admin, Manager có POV, Member hoặc Manager không có POV); test component web cho tab, khối `NO_ACCESS`, nút ẩn
- [x] Typecheck và test `api`, `web` xanh

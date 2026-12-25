# 10: Chuyển bang kèm đổi role giữ role mới

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/guild-context-fixes.md`](../../decisions/guild-context-fixes.md), [`docs/decisions/federation.md`](../../decisions/federation.md)

**What to build:** Admin sửa một thành viên, đổi bang sang Lon Ton và role thành Đương Gia trong cùng một lần lưu: API báo thành công nhưng người đó thành Member. `CharactersService` ghi role mới trước, rồi bước chuyển bang (`roleAfterMove`) hạ xuống. Quyền cấp cho Quản lý mất theo cách tương tự, và số ghế Đương Gia bị đếm ở bang cũ. Sau ticket này, role và quyền được đổi có chủ ý trong lần lưu đó được áp ở bang đích, ghế Đương Gia đếm ở bang đích.

Web luôn gửi kèm role hiện tại, nên "đổi có chủ ý" nghĩa là khác với role đang lưu. Nếu role không đổi thì giữ luật cũ: chuyển bang hạ Đương Gia và Quản lý xuống Member và bỏ quyền.

**Blocked by:** None (can start immediately)

**Model:** sonnet - luật role và quyền trong một transaction

**Status:** done

- [x] Chuyển bang kèm bổ nhiệm Đương Gia: ở bang đích với role Đương Gia
- [x] Bang đích đủ ghế Đương Gia: từ chối, không đổi gì, kể cả bang; bang cũ đủ ghế thì không cản
- [x] Chuyển bang kèm bổ nhiệm Quản lý với quyền: giữ role và quyền đã gửi
- [x] Chuyển bang mà role không đổi: về Member và mất quyền như hôm nay; Admin vẫn là Admin
- [x] Hạ Admin cuối cùng kèm chuyển bang vẫn bị từ chối
- [x] Nhật ký hai bang ghi đúng role cuối cùng
- [x] Test cho các trường hợp trên

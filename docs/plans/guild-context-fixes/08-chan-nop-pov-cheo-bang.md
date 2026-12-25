# 08: Không nộp POV vào bang mình không thuộc về

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/guild-context-fixes.md`](../../decisions/guild-context-fixes.md), [`docs/decisions/federation.md`](../../decisions/federation.md)

**What to build:** Admin của Giang Hồ chuyển web sang Lon Ton rồi nộp POV thì POV được lưu vào ngày đánh của Lon Ton dưới tên nhân vật Giang Hồ, và đăng vào kênh POV của Lon Ton. Spec yêu cầu người và ngày đánh cùng bang. Sau ticket này, `PovService.submit` từ chối bằng 403 với câu tiếng Việt khi nhân vật không thuộc bang đang thao tác, và web ẩn nút "Nộp POV" trong trường hợp đó. Xem, ẩn và hiện POV của bang khác vẫn là quyền của Admin, không đổi.

**Blocked by:** None (can start immediately)

**Model:** sonnet - luật mới ở API kèm hiển thị ở web

**Status:** done

- [x] Nhân vật khác bang: API trả 403, không lưu POV, không đăng Discord
- [x] Nhân vật cùng bang: nộp như hôm nay, từ web và từ lệnh `/pov`
- [x] Web: Admin ở bang khác bang của nhân vật không thấy nút "Nộp POV"
- [x] Test API cho hai trường hợp đầu; test web cho nút

# 11: Sửa được người tham gia đua mèo khi có người đã chuyển bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/guild-context-fixes.md`](../../decisions/guild-context-fixes.md), [`docs/decisions/federation.md`](../../decisions/federation.md)

**What to build:** Một người trong đợt đua đang mở của Giang Hồ chuyển sang Lon Ton. Từ đó, quản lý mở "Người tham gia" và lưu thì luôn nhận "Có thành viên không tồn tại.", vì API đòi mọi người trong danh sách thuộc bang, còn hộp thoại không liệt kê người đã chuyển nên không bỏ tick được. Sau ticket này, API chỉ kiểm tra bang với người mới thêm. Người đã có trong đợt đua thì được giữ, và hộp thoại vẫn hiện họ để bỏ tick.

**Blocked by:** None (can start immediately)

**Model:** sonnet - đổi luật kiểm tra ở API và danh sách ở web

**Status:** done

- [x] Đợt đua có người đã chuyển bang: lưu danh sách giữ nguyên hoặc thêm người khác đều được
- [x] Hộp thoại hiện người đã chuyển bang trong danh sách đã chọn và bỏ tick được
- [x] Thêm mới một người của bang khác: vẫn từ chối "Có thành viên không tồn tại."
- [x] Tạo đợt đua mới: luật không đổi
- [x] Test API cho các trường hợp trên; test web cho hộp thoại

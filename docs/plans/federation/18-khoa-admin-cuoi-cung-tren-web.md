# 18: Khoá "ADMIN cuối cùng" ở web không khoá nhầm

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md)

**What to build:** Tab Thành viên khoá nút xoá và ô chọn role của một ADMIN khi danh sách đang tải chỉ có một ADMIN. Từ ticket 01 danh sách chỉ chứa member của bang đang chọn, còn API đếm ADMIN trên cả liên đoàn, nên web khoá nhầm: ADMIN A ở Giang Hồ, ADMIN B ở Lon Ton, B mở Giang Hồ thì A bị khoá dù API cho phép. Sau ticket này, web không tự đoán "ADMIN cuối cùng" cho dòng của người khác nữa: API là nơi quyết định, và lỗi `LAST_ADMIN` của API hiện thành toast tiếng Việt. Web vẫn khoá ô chọn role trên dòng của chính ADMIN đang xem để không tự hạ mình.

**Blocked by:** None (can start immediately)

**Model:** sonnet - đổi luật khoá UI ở tab Thành viên, API giữ nguyên

**Status:** done

- [x] Dòng ADMIN của người khác: nút xoá và ô chọn role không còn bị khoá vì "ADMIN cuối cùng"
- [x] Dòng của chính ADMIN đang xem: ô chọn role vẫn khoá như hôm nay
- [x] API từ chối vì `LAST_ADMIN` (hạ hoặc xoá ADMIN cuối cùng của liên đoàn): web hiện câu báo tiếng Việt của API, không lỗi chung chung, dữ liệu không đổi
- [x] Bỏ phần code chỉ còn phục vụ luật khoá cũ (helper đếm ADMIN trong danh sách và test của nó), không để code chết
- [x] Test Vitest: hai ADMIN ở hai bang không khoá nhau; tự hạ mình vẫn khoá; lỗi `LAST_ADMIN` hiện toast
- [x] Test, typecheck, lint xanh (web)

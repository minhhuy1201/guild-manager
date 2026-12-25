# 03: Tab còn ở bang cũ không ghi được vào bang mới

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/guild-context-fixes.md`](../../decisions/guild-context-fixes.md), [`docs/decisions/federation.md`](../../decisions/federation.md)

**What to build:** Cookie bang dùng chung cho mọi tab. Đã tái hiện: tab B ở Giang Hồ đổi tên đội chưa lưu, tab A chuyển sang Lon Ton, tab B bấm Lưu thì tên đội ghi vào Lon Ton và vẫn báo thành công. Cùng loại: cấu hình Discord của bang, tên Ấn, tạo ngày đánh, chiến thuật, thành viên, Guest.

Sau ticket này, khi một tab chuyển bang (bằng header, hoặc tự chuyển theo ticket 01), các tab khác đang hiện bang cũ bị phủ một hộp thoại không tắt được, nói rõ bang vừa đổi, với hai lựa chọn: "Tải lại" để sang bang mới, và "Quay về <bang cũ>" để đặt lại cookie về bang của tab này và giữ bản nháp. Báo giữa các tab bằng `BroadcastChannel` có sẵn của trình duyệt, không thêm thư viện. Khi tab được mở lại từ nền, so lại bang thật với bang đang hiện để bắt trường hợp lỡ tin.

**Blocked by:** 01 (xem-pov-dung-bang), 02 (hoi-truoc-khi-chuyen-bang)

**Model:** sonnet - đồng bộ trạng thái giữa nhiều tab

**Status:** done

- [x] Tab A chuyển bang: tab B hiện hộp thoại, không bấm được Lưu phía sau và phím tắt lưu không chạy
- [x] "Tải lại": tab B sang bang mới; ở trang chi tiết thì về trang chính của chức năng như khi chuyển ở header
- [x] "Quay về": cookie về bang của tab B, hộp thoại đóng, bản nháp còn nguyên, lưu vào đúng bang; tab A đến lượt nó hiện hộp thoại
- [x] Tab đang ở đúng bang mới thì không hiện hộp thoại
- [x] Tab lỡ tin (ngủ nền) vẫn phát hiện lệch bang khi được mở lại
- [x] Người không phải Admin không bao giờ thấy hộp thoại này
- [x] Test web cho các trường hợp trên

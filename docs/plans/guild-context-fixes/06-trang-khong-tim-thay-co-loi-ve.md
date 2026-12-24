# 06: Trang chi tiết không tìm thấy có đường về

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/guild-context-fixes.md`](../../decisions/guild-context-fixes.md), [`docs/decisions/federation.md`](../../decisions/federation.md)

**What to build:** Mở POV, ngày đánh trong POV hoặc đợt đua mèo với id đã xoá hoặc không tồn tại thì nội dung trang chỉ có câu lỗi và nút "Thử lại", mà thử lại không bao giờ được. Sau ticket này, khi API trả 404, ba trang đó hiện câu lỗi kèm nút về trang chính của chức năng thay cho "Thử lại". Lỗi khác (mạng, 5xx) vẫn có "Thử lại". Ở trình vẽ chiến thuật đã có đường về, nhưng tiêu đề kẹt ở "Đang tải..." phía trên câu lỗi; sửa tiêu đề cho đúng.

**Blocked by:** None (can start immediately)

**Model:** sonnet - chạm bốn màn hình, tách 404 khỏi lỗi khác

**Status:** todo

- [ ] `/pov/<id lạ>`, `/pov/tran/<id lạ>`, `/dua-meo/<id lạ>`: có nút về `/pov`, `/pov`, `/dua-meo`, không có "Thử lại"
- [ ] Lỗi không phải 404 vẫn có "Thử lại" như hôm nay
- [ ] `/chien-thuat/<id lạ>`: tiêu đề không còn "Đang tải..." khi đã có lỗi
- [ ] Một cách làm chung cho ba trang, không chép ba lần
- [ ] Test cho 404 và cho lỗi khác

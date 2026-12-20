# 16: Nút "Gửi lại" Team notice có ngoại lệ ADMIN

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md)

**What to build:** Khi bot không nhắn được Team notice cho một member, kênh `ADMIN_ALERT` của bang có nút "Gửi lại". Hôm nay nút này lấy bang theo người bấm, nên ADMIN có dòng ở Giang Hồ (hoặc rescue admin) bấm trên cảnh báo của Lon Ton nhận "Không tìm thấy trận đánh này." và member không nhận được thông báo. Sau ticket này, ADMIN bấm "Gửi lại" ở cảnh báo của bang nào cũng gửi được, giống ngoại lệ ADMIN của nút điểm danh: bang lấy theo dòng nhân vật của member trong cảnh báo. Người không phải ADMIN giữ nguyên luật cũ (bang của chính họ).

**Blocked by:** None (can start immediately)

**Model:** sonnet - thêm một nhánh luật theo role trong router của bot

**Status:** done

- [ ] ADMIN bấm "Gửi lại" trên cảnh báo của bang khác bang nhà: Team notice gửi tới member, đọc battle day và đội hình của bang của member đó
- [ ] Cách chọn bang dùng lại đúng mẫu ngoại lệ ADMIN của nút điểm danh (`attendance-board`), không viết luật thứ hai
- [ ] Người không phải ADMIN bấm trên cảnh báo của bang khác vẫn bị từ chối như hôm nay
- [ ] Dòng nhật ký của lần bấm mang bang của member (không phải bang nhà của ADMIN), và chỉ ghi `SUCCESS` khi gửi thành công; gửi thất bại ghi đúng kết quả thất bại
- [ ] Member đã chuyển bang sau khi cảnh báo được gửi: trả câu báo rõ ràng, không lỗi 500 (cùng giới hạn với nút điểm danh)
- [ ] Test ở spec của interaction router: ADMIN khác bang, MEMBER/MANAGER khác bang, rescue admin
- [ ] Test, typecheck, lint xanh

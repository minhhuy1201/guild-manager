# 12: Bảng điểm danh trên Discord ghi tên bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/guild-context-fixes.md`](../../decisions/guild-context-fixes.md), [`docs/decisions/federation.md`](../../decisions/federation.md)

**What to build:** Nút "✅ Điểm danh ngay" luôn mở bảng của bang người bấm, dù tin thuộc bang khác. Đó là chủ ý, nhưng tiêu đề "Điểm danh · <tên>" không ghi bang và tên trận của hai bang giống nhau, nên dễ tưởng đã trả lời cho bang kia. Sau ticket này, tiêu đề có thêm tên bang của lịch đang hiện, ở mọi đường mở bảng: `/diem-danh`, `/diem-danh-ho`, nút trong tin, và bảng vẽ lại sau mỗi lần bấm. Bang nào được dùng thì không đổi.

**Blocked by:** None (can start immediately)

**Model:** sonnet - mọi đường dựng bảng phải mang thêm tên bang

**Status:** done

- [x] Tiêu đề bảng có tên bang ở cả bốn đường mở
- [x] Điểm danh hộ người bang khác: tên là bang của lịch đang hiện, không phải bang của người bấm
- [x] Tên bang lấy từ dữ liệu bang có sẵn, không viết cứng
- [x] Không vượt giới hạn 3 giây trả lời của Discord: không thêm lượt đọc tuần tự nào nếu chạy song song được
- [x] Test cho hai trường hợp đầu

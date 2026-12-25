# 07: Admin xem bang khác không thấy phần "của tôi"

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/guild-context-fixes.md`](../../decisions/guild-context-fixes.md), [`docs/decisions/federation.md`](../../decisions/federation.md)

**What to build:** Admin có nhân vật ở Giang Hồ chuyển sang Lon Ton rồi mở `/diem-danh` thì vẫn thấy "Tuần này của bạn" với nút Có/Không, "Xin nghỉ phép" và công tắc tự động điểm danh, trên lịch của Lon Ton. Nhân vật đó không thuộc Lon Ton nên API từ chối điểm danh và nghỉ phép ("Không tìm thấy thành viên."). Sau ticket này, khi nhân vật của người xem không thuộc bang đang chọn, các phần đó ẩn đi, và form nghỉ phép không chọn sẵn chính họ. Phần quản lý của bang vẫn hiện đủ. Form khảo sát lưu phái đã tự ẩn theo cách này, có thể lấy làm mẫu.

**Blocked by:** None (can start immediately)

**Model:** sonnet - luật hiển thị mới ở trang điểm danh và nghỉ phép

**Status:** done

- [x] Admin ở bang khác bang của nhân vật: không thấy thẻ "Tuần này của bạn", nút xin nghỉ cho mình và công tắc tự động điểm danh
- [x] Admin ở bang của mình, và mọi người khác: không đổi
- [x] Tài khoản chưa gán nhân vật: vẫn thấy lịch và câu nhắc như hôm nay
- [x] Form nghỉ phép mở từ phần quản lý ở bang khác: ô người nghỉ để trống, chỉ liệt kê thành viên bang đang chọn
- [x] Trong lúc chưa biết nhân vật thuộc bang nào, không nháy thẻ rồi ẩn
- [x] Test cho các trường hợp trên

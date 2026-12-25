# 03: Số người chưa điểm danh ngay trên nút lọc

Spec: [`00-overview.md`](00-overview.md)

**What to build:** trên `/diem-danh`, nút "Chưa điểm danh" ghi kèm số người, ví dụ "Chưa điểm danh (7)", giống nút
"Đã đánh (N)" bên cạnh. Quản lý biết còn bao nhiêu người mà không phải bấm lọc.

Quyết định:

- Đếm **người**, không đếm ô. Số trên nút bằng số dòng sẽ hiện khi bật nút, nên nó theo ô tìm tên và lưu phái đang chọn.
- Dùng `countUnanswered` có sẵn. Danh sách lọc và số đếm lấy từ cùng một phép tính.
- Chỉ đếm câu trả lời đã lưu, không tính các ô đang sửa dở.
- Bằng 0 thì ghi "(0)". Đang tải hoặc lỗi thì không ghi số.

**Blocked by:** None (can start immediately)

**Model:** sonnet - có luật đếm và sửa hơn hai file.

**Status:** done

- [ ] Test: người còn thiếu nhiều trận chỉ tính một lần; trận đã khoá không tính.
- [ ] Test: số đổi theo ô tìm tên và lưu phái, và bằng số dòng khi bật nút.
- [ ] Test: đang tải thì nút không có số; ai cũng trả lời rồi thì ghi "(0)".
- [ ] Màn lịch sử dùng chung bộ lọc này không đổi.

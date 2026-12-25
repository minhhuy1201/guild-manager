# 04: Nói rõ vì sao chưa bấm "Hoàn tất" được

Spec: [`00-overview.md`](00-overview.md)

**What to build:** ở form hoàn tất hồ sơ sau khi đăng nhập Discord, khi nút "Hoàn tất" còn khoá thì ngay trên nút có một
câu nói còn thiếu gì. Người mới không phải đoán.

Câu chữ:

- Thiếu cả hai: "Nhập tên ingame và chọn lưu phái để hoàn tất."
- Chỉ thiếu tên: "Nhập tên ingame để hoàn tất."
- Chỉ thiếu lưu phái: "Chọn lưu phái để hoàn tất."

**Blocked by:** None (can start immediately)

**Model:** sonnet - thêm luật chọn câu theo mục còn thiếu.

**Status:** done

- [ ] Test: ba trường hợp thiếu hiện đúng câu; tên chỉ có khoảng trắng tính là thiếu.
- [ ] Test: đủ thông tin thì câu mất và nút mở; đang gửi thì không hiện câu.
- [ ] Nút trỏ tới câu bằng `aria-describedby` khi câu đang hiện.
- [ ] Câu hiện hay mất không làm nút nhảy chỗ.

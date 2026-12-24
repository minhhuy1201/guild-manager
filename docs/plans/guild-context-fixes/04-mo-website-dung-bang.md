# 04: Nút "Mở website" trên Discord mở đúng bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/guild-context-fixes.md`](../../decisions/guild-context-fixes.md), [`docs/decisions/federation.md`](../../decisions/federation.md)

**What to build:** Nút "🌐 Mở website" dưới thông báo tuần và tin nhắc điểm danh dùng một địa chỉ chung (`/dang-nhap?redirect=%2F`), nên Admin bấm từ tin của Lon Ton lại thấy điểm danh của bang đang chọn trên web. Sau ticket này, địa chỉ mang slug của bang đăng tin, và Admin tới trang điểm danh của đúng bang đó. Web chỉ chuyển khi người mở là Admin và bang trong link khác bang đang chọn, bằng cách chuyển tại chỗ của ticket 01; xong thì bỏ tham số bang khỏi địa chỉ để tải lại trang sau này không chuyển ngược. Với người khác, tham số không có tác dụng.

Không đụng nút "Xem trên website" của khảo sát lưu phái: trang đó đang ẩn có chủ ý và lệnh khảo sát đang tắt.

**Blocked by:** 01 (xem-pov-dung-bang)

**Model:** sonnet - đổi link của bot và cách web đọc link

**Status:** todo

- [ ] Link trong thông báo tuần, thông báo gửi tay và tin nhắc mang đúng bang của tin
- [ ] Admin đang ở bang khác bấm link: tới trang điểm danh, header đúng bang của tin, địa chỉ không còn tham số bang
- [ ] Admin chưa đăng nhập: đăng nhập Discord xong vẫn tới đúng bang
- [ ] Thành viên và Đương Gia: tới điểm danh của bang mình, không lỗi
- [ ] Slug lạ trong link: bỏ qua, không khoá người dùng khỏi app
- [ ] Test API cho địa chỉ trong tin; test web cho Admin, người thường và slug lạ

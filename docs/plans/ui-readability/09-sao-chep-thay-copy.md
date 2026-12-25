# 09: Viết "Sao chép" thay cho "copy"

Spec: [`00-overview.md`](00-overview.md)

**What to build:** khi bot chưa đăng được đội hình, bảng hướng dẫn tự đăng và các toast của nó dùng "sao chép" thay cho
"copy", đúng luật chính tả trong `.claude/rules/web/display.md` mục "Copy spelling".

Bốn chỗ trong bảng thông báo thủ công: toast trình duyệt từ chối, toast thành công, câu hướng dẫn, câu báo bang chưa chọn
kênh hoặc role. Chỉ đổi chữ người dùng đọc; tên hàm, tên biến và icon `Copy` giữ nguyên.

**Blocked by:** None (can start immediately)

**Model:** haiku - một file và test của nó, chỉ đổi chữ theo mẫu nút "Sao chép nội dung" đã có.

**Status:** done

- [ ] Không còn chữ "copy" nào người dùng đọc được trong bảng này.
- [ ] Test: toast thành công ghi "Đã sao chép nội dung thông báo."

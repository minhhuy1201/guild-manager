# 04: `/chao-mung` tự điền kênh phái

Spec: [`docs/specs/discord-command-options.md`](../../specs/discord-command-options.md) · Decisions: `docs/decisions/discord-command-options.md` (chưa có cho tới quyết định đầu tiên sau khi duyệt)

**What to build:** `/chao-mung` chỉ còn option `nguoi`. Bot tự biết lưu phái của người mới: đúng một role phái thì dùng role đó; không có hoặc có nhiều role phái thì dùng lưu phái trong hồ sơ. Lời chào dẫn tới kênh phái mà bang được chọn ở ticket 01 đã cấu hình ở ticket 03. Không biết lưu phái, hoặc bang chưa chọn kênh phái đó, thì lời chào vẫn đăng và chỉ thiếu dòng "Chat lưu phái".

Quy tắc "đúng một role phái" đã có ở phần đăng nhập. Dùng chung quy tắc đó qua public API của module, không viết bản thứ hai.

**Blocked by:** 01 (Bỏ option `bang` và báo lỗi tham số rõ ràng), 03 (Kênh phái theo bang trong tab "Bang hội")

**Model:** sonnet - có luật chọn lưu phái và rẽ nhánh lời chào

**Status:** done

- [ ] Option duy nhất của `/chao-mung` là `nguoi`, bắt buộc
- [ ] Test cho: một role phái; role phái khác lưu phái trong hồ sơ (role thắng); nhiều role phái và có hồ sơ; nhiều role phái và không có hồ sơ; không role và không hồ sơ; biết lưu phái nhưng bang chưa chọn kênh
- [ ] Kênh phái lấy đúng bang khi Admin chào người của bang kia
- [ ] Thiếu kênh Bang chiến, Nghịch Thuỷ Hàn hoặc Khám acc thì vẫn từ chối như trước
- [ ] Lời chào chỉ ping người mới
- [ ] `docs/production.md` có mục phát hành: chạy `discord:register` ngay sau deploy (trước đó Discord còn hiện `bang` nhưng bot bỏ qua), rồi chọn kênh phái cho từng bang

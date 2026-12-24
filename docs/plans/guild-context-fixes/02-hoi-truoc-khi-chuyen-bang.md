# 02: Hỏi về bản nháp trước khi chuyển bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/guild-context-fixes.md`](../../decisions/guild-context-fixes.md), [`docs/decisions/federation.md`](../../decisions/federation.md)

**What to build:** Hiện nay `useSwitchGuild` ghi cookie bang mới xong mới tải lại trang. Khi có bản nháp, trình duyệt hỏi rời trang; bấm Huỷ thì màn hình vẫn ở bang cũ nhưng mọi lời gọi đã sang bang mới, và chọn lại bang cũ ở header không có tác dụng (đã tái hiện trên trình duyệt với bản vẽ chiến thuật). Sau ticket này, nếu trang có thay đổi chưa lưu thì hộp thoại của app hỏi trước khi gọi `/chon-bang`. Huỷ thì không có gì thay đổi. Đồng ý thì chuyển, và hộp thoại rời trang của trình duyệt không hỏi thêm lần nữa.

Bốn nơi có bản nháp: xếp team, lưới điểm danh, trình vẽ chiến thuật, và tab cấu hình Discord của bang ("Bang hội"). Tab cuối hôm nay chưa có cảnh báo nào khi rời trang; thêm cho giống ba nơi kia. Dùng một cơ chế chung để header biết trang có bản nháp, không để header biết từng tính năng.

**Blocked by:** None (can start immediately)

**Model:** sonnet - luồng xác nhận mới, chạm bốn màn hình có bản nháp

**Status:** todo

- [ ] Có bản nháp, chọn bang khác, bấm Huỷ: không có lời gọi `/chon-bang`, bản nháp còn nguyên, chọn bang vẫn hoạt động bình thường
- [ ] Có bản nháp, chọn bang khác, đồng ý: chuyển bang và không bị trình duyệt hỏi lần hai
- [ ] Đồng ý nhưng `/chon-bang` từ chối: báo lỗi, bản nháp còn nguyên, cảnh báo rời trang hoạt động trở lại
- [ ] Không có bản nháp: chuyển ngay, không hỏi
- [ ] Tab cấu hình Discord có thay đổi chưa lưu: tải lại hoặc đóng tab thì trình duyệt cảnh báo
- [ ] Hộp thoại dùng thành phần xác nhận sẵn có của app, chữ tiếng Việt
- [ ] Test cho bốn trường hợp đầu, và cho việc mỗi màn hình trong bốn màn hình báo có bản nháp

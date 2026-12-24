# 01: "Xem POV" từ Discord mở đúng bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/guild-context-fixes.md`](../../decisions/guild-context-fixes.md), [`docs/decisions/federation.md`](../../decisions/federation.md)

**What to build:** Admin bấm "Xem POV" trong tin của Lon Ton khi web đang ở Giang Hồ thì hiện nay nhận 404 "Không tìm thấy POV.", vì `PovService.open` chỉ tìm trong bang đang chọn và link `/pov/<id>` không mang bang. Sau ticket này, khi người gọi là Admin và POV thuộc bang khác, API trả trạng thái mới `OTHER_GUILD` kèm `guildId` trong `povOpenResultSchema`. Web nhận trạng thái đó thì tự ghi bang mới qua `POST /chon-bang` rồi tải lại đúng địa chỉ đang mở, nên POV mở ra và header đúng bang. Link trong tin Discord giữ nguyên, nên tin đã đăng trước đây cũng chạy.

Việc chuyển này phải ở lại trang, khác với chuyển bằng tay ở header (`useSwitchGuild` đưa trang chi tiết về trang chính của chức năng, commit `f6c21dab`).

**Blocked by:** None (can start immediately)

**Model:** sonnet - thêm trạng thái vào kiểu dữ liệu chung, đi qua shared, API và web

**Status:** todo

- [ ] Admin mở POV của bang khác: API trả `OTHER_GUILD` kèm `guildId`, không ghi lượt xem
- [ ] Người không phải Admin mở POV của bang khác: vẫn 404 như hôm nay, không lộ là POV tồn tại
- [ ] Id không tồn tại ở bang nào: vẫn 404 với mọi người, kể cả Admin
- [ ] Web nhận `OTHER_GUILD`: chuyển bang, tải lại đúng `/pov/<id>`; trong lúc chuyển hiện trạng thái đang tải, không nháy lỗi
- [ ] Chuyển bang thất bại (`/chon-bang` từ chối): hiện câu lỗi, không lặp lại vô hạn
- [ ] Chuyển bang bằng tay ở header khi đang xem `/pov/<id>` vẫn về `/pov`
- [ ] Test API cho ba trường hợp đầu; test web cho chuyển thành công và thất bại

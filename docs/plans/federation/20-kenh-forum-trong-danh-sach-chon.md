# 20: Chọn được kênh forum làm kênh Khám acc ở tab Bang hội

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md)

**What to build:** Kênh Khám acc của bang là một kênh forum của Discord: người mới đăng mỗi bài (một thread) cho một account. Dropdown kênh ở `/thiet-lap` > "Bang hội" không liệt kê kênh forum nên không chọn được. Nguyên nhân (đọc từ code): `toChannelOptions` (`apps/api/src/modules/guilds/discord-server-options.ts`) chỉ giữ kênh loại 0 (text) và 5 (announcement), mà kênh forum là loại 15 (và kênh media loại 16; theo hiểu biết về Discord API, chưa kiểm chứng trong session này). Bot không bao giờ đăng vào Khám acc: kênh này chỉ được nhắc bằng `<#id>` trong lời chào `/chao-mung` (`chao-mung.command.ts:38`), cũng như Nghịch Thuỷ Hàn (`:36`). Vì vậy hai mục đích này không cần kênh bot gửi tin được. Sau ticket này, dropdown của Khám acc và Nghịch Thuỷ Hàn liệt kê thêm kênh forum (và media); năm mục đích còn lại, nơi bot thật sự đăng tin, giữ nguyên bộ lọc cũ.

`/cau-hinh-kenh` không thay được màn web cho trường hợp này: lệnh gửi một tin xác nhận vào kênh nơi gõ lệnh trước khi lưu (`cau-hinh-kenh.command.ts`), và theo hiểu biết về Discord, không gửi tin thường trực tiếp vào kênh forum được (chưa kiểm chứng), nên kênh forum không đặt được bằng lệnh. Một thread bên trong forum thì gõ lệnh được, nhưng sẽ lưu id của thread chứ không phải của forum.

**Blocked by:** None (can start immediately)

**Model:** sonnet - thêm trường loại kênh vào danh sách, lọc theo mục đích ở web, không đổi schema Prisma

**Status:** todo

**Việc cần kiểm chứng trước khi code** (như ghi chú "verified against the local test application" trong `DiscordServerClient`; ghi kết quả vào decision log):
- `GET /guilds/{id}/channels` trả kênh forum (loại 15) và media (loại 16) với bot token, kèm `name`, `parent_id`.
- `<#id>` của kênh forum trong tin của bot dẫn đúng tới forum.
- Gõ `/cau-hinh-kenh` trong kênh forum bị từ chối đúng như dự đoán (để ghi vào ticket cho người sau).

**Quyết định cần chủ app chốt** (đề xuất kèm theo):
- Chỉ cho forum ở Khám acc và Nghịch Thuỷ Hàn (hai mục đích bot không đăng vào), hay cho cả bảy? Đề xuất: chỉ hai mục đích đó. Ở năm mục đích còn lại bot gửi tin thật, và gửi vào forum sẽ lỗi lúc chạy, ở chỗ không ai theo dõi.
- Kênh media (loại 16) có đi cùng forum không? Đề xuất: có, cùng quy tắc, vì hai loại này cùng không nhận tin thường.

- [ ] `DiscordChannelOption` mang loại kênh (text, announcement, forum, media) và `toChannelOptions` liệt kê thêm forum, media; có test API cho cả bốn loại, kênh thoại vẫn bị loại
- [ ] Ở tab Bang hội, dropdown Khám acc và Nghịch Thuỷ Hàn liệt kê forum và media; năm dropdown còn lại không liệt kê (test web)
- [ ] Chọn forum cho Khám acc rồi lưu qua `PUT /guilds/discord` thành công, mở lại thấy đúng tên forum thay vì "Kênh bot không thấy (id)"
- [ ] Kiểm tra API lưu: một id kênh forum được chấp nhận cho Khám acc và Nghịch Thuỷ Hàn, và bị từ chối (hoặc ghi rõ là không kiểm tra) cho năm mục đích còn lại
- [ ] `/chao-mung` nhắc đúng forum đã lưu bằng `<#id>` (kiểm tra bằng tay)
- [ ] Test, typecheck, lint xanh cả api và web; ghi kết quả các việc kiểm chứng vào `docs/decisions/federation.md`

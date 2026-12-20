# 20: Chọn được kênh forum làm kênh Khám acc ở tab Bang hội

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md)

**What to build:** Kênh Khám acc của bang là một kênh forum của Discord: người mới đăng mỗi bài (một thread) cho một account. Dropdown kênh ở `/thiet-lap` > "Bang hội" không liệt kê kênh forum nên không chọn được. Nguyên nhân (đọc từ code): `toChannelOptions` (`apps/api/src/modules/guilds/discord-server-options.ts`) chỉ giữ kênh loại 0 (text) và 5 (announcement), mà kênh forum là loại 15 và kênh media loại 16 (theo hiểu biết về Discord API, chưa kiểm chứng trong session này). Trong bảy mục đích, bot chỉ đăng tin vào bốn (Bang chiến, Thông báo chung, Cảnh báo admin, POV); ba mục đích còn lại chỉ được nhắc bằng `<#id>`: Khám acc và Nghịch Thuỷ Hàn trong lời chào `/chao-mung` (đọc ở `chao-mung.command.ts:38` và `:36`, nhắc ở `:45` và `:43`), Báo bận trong tin thông báo đội hình, bản thân tin đó đăng vào Bang chiến (`formation-announcer.service.ts:108`). Ba mục đích này không cần kênh bot gửi được tin. Sau ticket này, dropdown của ba mục đích đó liệt kê thêm kênh forum và media; bốn mục đích còn lại giữ bộ lọc cũ.

`/cau-hinh-kenh` không thay được màn web cho trường hợp này: lệnh gửi một tin xác nhận vào kênh nơi gõ lệnh trước khi lưu (`cau-hinh-kenh.command.ts`), và theo hiểu biết về Discord, không gửi tin thường trực tiếp vào kênh forum được (chưa kiểm chứng), nên kênh forum không đặt được bằng lệnh. Gõ lệnh trong một bài của forum thì theo hiểu biết về Discord sẽ lưu id của bài đó chứ không phải id của forum (chưa kiểm chứng).

**Blocked by:** None (can start immediately)

**Model:** sonnet - thêm trường loại kênh vào danh sách, lọc theo mục đích ở web, không đổi schema Prisma

**Status:** code done; Discord verifications and the manual `/chao-mung` check pending (see decision log 2026-12-20)

**Việc cần kiểm chứng trước khi code** (như ghi chú "verified against the local test application" trong `DiscordServerClient`; ghi kết quả vào decision log):
- `GET /guilds/{id}/channels` trả kênh forum (loại 15) và media (loại 16) với bot token, kèm `name`, `parent_id`.
- `<#id>` của kênh forum trong tin của bot dẫn đúng tới forum.
- Gõ `/cau-hinh-kenh` trong kênh forum bị từ chối; gõ trong một bài của forum thì `channel_id` là id của bài đó. Làm cả hai với kênh media.
- Kênh forum và media không nhận tin thường từ bot (cơ sở của việc loại chúng khỏi bốn mục đích bot đăng tin).

**Quyết định cần chủ app chốt** (đề xuất kèm theo):
- Cho forum ở những mục đích nào? Đề xuất: ba mục đích chỉ được nhắc (Khám acc, Nghịch Thuỷ Hàn, Báo bận). Ở bốn mục đích còn lại bot gửi tin thật, và gửi vào forum sẽ lỗi lúc chạy, ở chỗ không ai theo dõi.
- Kênh media (loại 16) có đi cùng forum không? Đề xuất: có, cùng quy tắc, vì theo hiểu biết về Discord hai loại này cùng không nhận tin thường (chưa kiểm chứng).
- API lưu có kiểm tra loại kênh không? Hôm nay `updateDiscordConfig` ghi mọi id nhận được, không đối chiếu danh sách kênh của server (`guilds.service.ts:140-154`). Đề xuất: không thêm kiểm tra ở server, vì dropdown là đường duy nhất đặt kênh trên web và `/cau-hinh-kenh` đã tự kiểm tra bot gửi được tin; một kiểm tra thêm là một chỗ nữa phải theo kịp danh sách loại kênh.

- [ ] `DiscordChannelOption` mang loại kênh (text, announcement, forum, media) và `toChannelOptions` liệt kê thêm forum, media; có test API cho cả bốn loại, kênh thoại vẫn bị loại
- [ ] Ở tab Bang hội, dropdown Khám acc, Nghịch Thuỷ Hàn và Báo bận liệt kê forum và media; bốn dropdown còn lại không liệt kê (test web); quy tắc "mục đích nào nhận forum" nằm ở một chỗ, trong `packages/shared`
- [ ] Chọn forum cho Khám acc rồi lưu qua `PUT /guilds/discord` thành công, mở lại thấy đúng tên forum thay vì "Kênh bot không thấy (id)"
- [ ] `/chao-mung` nhắc đúng forum đã lưu bằng `<#id>` (kiểm tra bằng tay)
- [ ] Test, typecheck, lint xanh cả api và web; ghi kết quả các việc kiểm chứng và ba quyết định trên vào `docs/decisions/federation.md`

# 10: Đăng nhập theo Discord role

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** Lúc đăng nhập app đọc role và nickname trong server. Role bang chọn Guild, role phái đồng bộ phái. Người mới luôn qua bước "Hoàn tất hồ sơ" xác nhận tên ingame. Có role cả hai Guild hoặc không có role nào thì bị từ chối với câu rõ ràng. Member đổi role bang thì tự chuyển Guild.

**Blocked by:** 04, 08

**Model:** sonnet - auth flow change; the pending-registration table is new and no existing data depends on it

**Status:** done

- [x] Scope OAuth `identify guilds.members.read`; callback đọc member qua `GET /users/@me/guilds/{DISCORD_GUILD_ID}/member`
- [x] `resolveMembership` (pure) phủ mọi nhánh trong spec mục Đăng nhập, kể cả Guild chưa nối Discord, rescue admin, ADMIN, không ở server; mỗi nhánh có test
- [x] Bảng đăng ký chờ 15 phút; trang `/dang-nhap/hoan-tat` với ô "Tên ingame" điền sẵn nickname và phái điền sẵn khi có đúng một role phái; gửi đi thì tạo member và phát token
- [x] `CharactersService.moveToGuild` là chỗ duy nhất đổi Guild: hạ Đương Gia thành MEMBER, MANAGER mất Grants, gỡ ô đội hình chưa đánh của Guild cũ
- [x] Phái ghi đè khi có đúng một role phái; tên không bao giờ đồng bộ lại
- [x] Câu báo lỗi `khong-thuoc-bang` (đổi câu), `trung-role-bang`, `khong-o-server` đúng như spec
- [x] Tab Thành viên: lọc "chưa liên kết Discord", ghi chú "đồng bộ từ Discord" cạnh ô phái
- [x] `docs/architecture.md` §4.3 cập nhật luồng đăng nhập
- [x] Test, typecheck, lint xanh

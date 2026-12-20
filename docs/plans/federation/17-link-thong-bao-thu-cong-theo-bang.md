# 17: Link thông báo thủ công của team builder theo bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** Khi bot đăng đội hình thất bại, trang Xếp team hiện khối "thông báo thủ công" với đoạn text để copy-paste lên Discord. Đoạn text đó ping role bang và link kênh Báo bận lấy từ hai biến build-time `NEXT_PUBLIC_DISCORD_GUILD_ROLE_ID` và `NEXT_PUBLIC_DISCORD_BAO_BAN_CHANNEL_ID`, luôn trỏ vào Giang Hồ: người xếp team của Lon Ton copy sẽ ping nhầm role Giang Hồ. Sau ticket này, đoạn text dùng role bang và kênh `BAO_BAN` của bang đang chọn, đọc từ cấu hình Discord của bang (ticket 08), và hai biến env bị bỏ hẳn.

**Blocked by:** None (can start immediately)

**Model:** sonnet - endpoint mới và bỏ env build-time, không migrate dữ liệu

**Status:** done

- [x] Endpoint mới dưới quyền `TEAM_BUILDER` trong module team-builder trả role bang và kênh Báo bận của bang đang chọn (`@CurrentGuild()`); không dùng lại `GET /guilds/discord` vì endpoint đó đòi Đương Gia
- [x] Bang chưa chọn role hoặc chưa chọn kênh Báo bận: khối thông báo thủ công nói rõ thiếu gì và ai chọn ở đâu (tab "Bang hội"), không sinh text với id rỗng
- [x] Shape trả về khai báo bằng một Zod schema trong `packages/shared`
- [x] Khối thông báo thủ công dùng giá trị từ endpoint; ADMIN đổi bang ở logo thì text đổi theo
- [x] Bỏ hai biến `NEXT_PUBLIC_DISCORD_*` khỏi code web, `.env.example`, CI và docs (`docs/development.md`, `docs/production.md` §3)
- [x] `rollout.md` thêm bước xoá hai biến đó trên Vercel sau khi deploy, và bỏ dòng ghi chú về chúng trong mục "Lưu ý sau deploy"
- [x] Suite Postgres thêm case: actor bang A đọc endpoint nhận cấu hình bang A, không bao giờ của bang B
- [x] Test Vitest cho khối thông báo thủ công: có đủ cấu hình, thiếu role, thiếu kênh
- [x] Test, typecheck, lint xanh (api, web, shared build)

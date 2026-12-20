# 08: Cấu hình Discord theo bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** ADMIN (và sau ticket 11, Đương Gia cho Guild mình) chọn role và bảy kênh Discord của Guild trong tab "Bang hội" của `/thiet-lap`, từ dropdown lấy trực tiếp từ server. ADMIN chọn tám role phái một lần cho cả Liên đoàn. Mọi tin bot đăng vào kênh và ping role của đúng Guild. Năm biến env cũ bị bỏ.

**Blocked by:** 01

**Model:** opus - migrates `BotChannel` to key `(guildId, purpose)` and adds the class-role table

**Status:** done

- [x] Trước khi xây màn hình: gọi thử bằng bot token endpoint lấy danh sách role và danh sách kênh của server, ghi kết quả vào decision log; nếu không lấy được thì dừng và hỏi
- [x] `BotChannel` khoá `(guildId, purpose)` với bảy mục đích; `BotChannelPurpose` trong `packages/shared/enums`; dòng cũ thuộc `giang-ho`
- [x] Bảng role phái (một dòng mỗi phái)
- [x] `GuildsService` là nơi duy nhất đọc và ghi cấu hình Discord của Guild; `DISCORD_GUILD_ID` vào `env.validation.ts`
- [x] `DISCORD_GUILD_ROLE_ID` và bốn biến `DISCORD_*_CHANNEL_ID` bị bỏ khỏi code, `.env.example`, `docs/development.md` §3, `docs/production.md` §3
- [x] Thông báo, đội hình, Team notice, khảo sát, POV, đua mèo, `/chao-mung` dùng role và kênh của Guild; kênh thiếu báo lỗi nêu tên kênh và tên Guild
- [x] `/cau-hinh-kenh` ghi kênh cho Guild của người gõ, đủ bảy mục đích
- [x] Tab "Bang hội" hiện cảnh báo khi Guild chưa nối Discord
- [x] Test, typecheck, lint xanh

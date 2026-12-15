# 03: Đăng POV lên kênh Discord khi nộp

Spec: [`docs/specs/pov.md`](../../specs/pov.md). Sketch (hợp đồng): [`architecture.md`](architecture.md). Decision log: [`docs/decisions/pov.md`](../../decisions/pov.md) (entry mới nhất thắng spec). Thuật ngữ: [`GLOSSARY.md`](../../../GLOSSARY.md) mục POV.

**What to build:** Web gọi `POST /povs` để nộp. POV được lưu, rồi bot đăng tin vào kênh POV: "Tên - Class - Team · <nhãn trận> · trận N" (team null thì ghi "Ngoài đội hình"), kèm link button "Xem POV" trỏ tới `<webOrigin>/pov/<id>`. Admin chọn kênh bằng `/cau-hinh-kenh` với lựa chọn mới `POV`. Chưa cấu hình kênh, hoặc Discord từ chối: POV vẫn lưu, response báo `posted: false` kèm lý do.

**Blocked by:** 02

**Model:** sonnet - service điều phối mới cộng endpoint, có nhánh lỗi

**Status:** done

- [x] `PovAnnouncerService.submitAndPost(member, input)` trong `discord-bot` trả `PovSubmitOutcome` (sketch §3). Đây là hàm duy nhất ghép nộp với đăng tin, ticket 05 sẽ dùng lại.
- [x] `PovSubmitController` (`POST /povs`, `JwtAuthGuard` + `MemberGuard`) đặt trong `discord-bot`, theo mẫu `CatRaceAnnounceController`. Body là DTO từ `povSubmitSchema`.
- [x] `BotChannelPurpose` có thêm `POV`. `/cau-hinh-kenh` có thêm lựa chọn và câu xác nhận tương ứng.
- [x] Tin dựng bằng một hàm thuần (`pov-message`), có test. Chừa chỗ cho nút Insight sẽ thêm ở ticket 06.
- [x] Test: đăng thành công, chưa cấu hình kênh, Discord lỗi, người đã rời guild bị 403. Prior art: `cat-race-announcer.service.spec.ts`, `cau-hinh-kenh.command.spec.ts`.
- [x] `pnpm --filter api test`, `typecheck`, `lint` xanh.

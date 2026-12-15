# 08: Cập nhật docs

Spec: [`docs/specs/pov.md`](../../specs/pov.md). Sketch (hợp đồng): [`architecture.md`](architecture.md). Decision log: [`docs/decisions/pov.md`](../../decisions/pov.md) (entry mới nhất thắng spec). Thuật ngữ: [`GLOSSARY.md`](../../../GLOSSARY.md) mục POV.

**What to build:** Người đọc docs sau này thấy POV trong data model, và biết các bước cấu hình khi ship.

**Blocked by:** 02, 03

**Model:** haiku - 2 file, theo mẫu bảng model ở `docs/architecture.md` §5 và các bước cấu hình đang có trong `docs/production.md`, không có logic

**Status:** done

- [x] `docs/architecture.md` §5: thêm `Pov` và `PovView` vào sơ đồ `erDiagram` (`BattleSession` có nhiều `Pov`, `Pov` có nhiều `PovView`, `Character` nộp `Pov`). Thêm một dòng bảng cho mỗi model, nêu snapshot, xoá mềm, unique index một phần, `viewerId` là id thường không relation. Thêm `POV` vào dòng `BotChannel`.
- [x] `docs/production.md`: chạy `pnpm --filter api discord:register` sau khi deploy để đăng ký `/pov`, chạy `/cau-hinh-kenh` chọn `POV`, và tuỳ chọn giới hạn `/pov` theo kênh ở Server Settings > Integrations.
- [x] Chỉ dùng dấu gạch nối `-`, không dùng em dash.

# 04: Trang POV trên web

Spec: [`docs/specs/pov.md`](../../specs/pov.md). Sketch (hợp đồng): [`architecture.md`](architecture.md). Decision log: [`docs/decisions/pov.md`](../../decisions/pov.md) (entry mới nhất thắng spec). Thuật ngữ: [`GLOSSARY.md`](../../../GLOSSARY.md) mục POV.

**What to build:** Thành viên vào mục "POV" trên thanh điều hướng, thấy các ngày đánh đã bắt đầu (mới nhất ở trên, kèm số POV). Bấm một ngày thì thấy POV nhóm theo trận 1 và trận 2, mỗi dòng "Tên - Class - Team", cùng form nộp (chọn trận, dán link). Bấm một POV, hoặc bấm "Xem POV" trên Discord, thì tới trang một POV: link YouTube hiện player nhúng, link khác hiện nút "Mở link" (tab mới). POV đã ẩn, xoá hoặc thay thì hiện thông báo; POV bị thay có nút sang POV đang hiện. Mỗi lần mở được ghi view.

**Blocked by:** 03

**Model:** sonnet - feature web mới với 3 route và các trạng thái

**Status:** done

- [x] API `pov` module: `PovController` với `GET /povs/days`, `GET /povs/days/:sessionId`, `POST /povs/:id/open`, gắn `JwtAuthGuard` + `MemberGuard`, có test controller.
- [x] Web: `features/pov` (`api/`, `hooks/`, `components/`, `index.ts`). Route trong `config/routes.ts`: `/pov`, `/pov/tran/[sessionId]`, `/pov/[id]`. Mỗi page là thin page theo `docs/architecture.md` §7. Mục điều hướng mới.
- [x] Form nộp gọi `POST /povs`. Response `posted: false` thì hiện cảnh báo rõ (chưa cấu hình kênh POV, hoặc Discord lỗi), POV vẫn hiện trong danh sách.
- [x] Trang một POV gọi `open` đúng một lần mỗi lần mở trang (không gọi hai lần do render lại).
- [x] Theo các rule `.claude/rules/web/` (`data-flow`, `display`, `interaction`).
- [x] Test Vitest: danh sách, form nộp (thành công, `posted: false`, lỗi), trang POV với YouTube, link khác và các trạng thái. Prior art: `features/class-survey/__tests__/`.
- [x] `pnpm --filter web test`, `typecheck`, `lint` xanh. `pnpm --filter api test` xanh.

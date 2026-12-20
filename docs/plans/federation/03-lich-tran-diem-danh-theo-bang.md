# 03: Lịch trận và điểm danh theo bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** Mỗi Guild có lịch trận và Guild War riêng (cùng luật deadline và luân phiên 2→1→2). Điểm danh, nghỉ phép, Auto-attend và lịch sử điểm danh của một Guild không bao giờ thấy battle day hay member của Guild kia.

**Blocked by:** 01, 02

**Model:** opus - migrates `BattleSession` (`guildId`, Guild War ids re-keyed from `gw-<date>` to `gw-<guildId>-<date>`)

**Status:** done

- [x] `BattleSession.guildId` bắt buộc; Guild War id `gw-<guildId>-<YYYY-MM-DD>`; dòng cũ đổi id thành `gw-giang-ho-<ngày>`, dữ liệu con đi theo nhờ cascade
- [x] Tạo Guild War lúc đọc, danh sách tuần, tuần đang mở, battle day đã bắt đầu: đều theo Guild
- [x] Ghi điểm danh (của mình, hộ, nút) từ chối khi character và battle day khác Guild
- [x] Nghỉ phép và Auto-attend chỉ ảnh hưởng battle day của Guild của member
- [x] Đọc, sửa, xoá, mở lại điểm danh theo id của Guild khác trả 404
- [x] Suite Postgres thêm case cho battle-sessions, attendance, leaves
- [x] Test cho luật Guild War theo Guild nằm cạnh `session-schedule`
- [x] Test, typecheck, lint xanh

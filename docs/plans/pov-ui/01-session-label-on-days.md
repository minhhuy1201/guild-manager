# 01: Nhãn buổi đánh chuẩn ở danh sách ngày POV

Spec: [`docs/specs/pov.md`](../../specs/pov.md). Decision log: [`docs/decisions/pov.md`](../../decisions/pov.md), entry 2026-12-16 (entry mới nhất thắng spec). Rule hiển thị: `.claude/rules/web/display.md` (mục "A battle → the swords icon and the primary colour"). Hướng thiết kế: `docs/design-direction.md`.

**What to build:** Danh sách ngày đánh ở trang POV trông như mọi chỗ khác trong app nhắc tới một buổi đánh: Bang Chiến có icon kiếm và màu primary, Scrim không có, kèm badge số trận. Tên buổi đánh do backend dựng, frontend không tự ghép "GW dd/MM - đối thủ" nữa. Số POV của ngày là một chip gọn bên phải. Nút "POV của tôi" đang là một nút đổi variant được thay bằng cặp tab "Tất cả / Của tôi", theo kiểu tab buổi đánh đang có (`session-tabs`).

**Blocked by:** None (can start immediately)

**Model:** sonnet - đổi interface `PovDaySummary` dùng chung giữa API và web

**Status:** done

- [ ] `PovDaySummary` trong `@guild/shared` có thêm `label` (dựng bằng hàm format nhãn buổi đánh mà API đang dùng cho các buổi khác) và `matchCount`. API điền cả hai ở mọi chỗ trả `PovDaySummary` (danh sách ngày, chi tiết ngày). Test service cập nhật.
- [ ] Thẻ ngày dùng `SessionLabel` và `sessionTintClass`; đối thủ (nếu có) và giờ đánh là dòng phụ màu muted; số POV là chip bên phải. Cả thẻ bấm được như hiện tại, có hover và focus ring.
- [ ] Hàm web tự ghép tên ngày (`dayLabel`) bị xoá. Mọi chỗ đang gọi nó (tiêu đề màn ngày, "POV của tôi") chuyển sang `label` từ API hoặc `SessionLabel`.
- [ ] Lọc "Tất cả / Của tôi" là tab, có trạng thái chọn đọc được bằng screen reader.
- [ ] Ngày chưa có POV nào vẫn hiện, chip số ghi 0 ở tone muted.
- [ ] Test web cho danh sách ngày (GW có icon kiếm, Scrim không, chuyển tab) và test API cho field mới. `pnpm --filter api test`, `pnpm --filter web test`, typecheck và lint xanh.

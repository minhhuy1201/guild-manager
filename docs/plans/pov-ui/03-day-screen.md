# 03: Làm lại màn POV của một ngày

Spec: [`docs/specs/pov.md`](../../specs/pov.md). Decision log: [`docs/decisions/pov.md`](../../decisions/pov.md), entry 2026-12-16 (entry mới nhất thắng spec). Rule: `.claude/rules/web/display.md`, `components.md`, `interaction.md`. Hướng thiết kế: `docs/design-direction.md`.

**What to build:** Màn một ngày đánh cho thấy ngay ai đã nộp POV trận nào. Hành động chính "Nộp POV" nằm ở đầu màn, không phải cuộn qua mọi trận mới tới. Mỗi trận là một khối có tiêu đề "Trận N" và số POV; mỗi POV là một hàng có avatar class, tên đậm, chip team, dấu "của tôi" khi là POV của mình, và badge trạng thái khi Admin xem POV đã ẩn, đã bị thay hoặc đã xoá. Cả hàng bấm được để mở POV. Trận chưa có POV thu thành một dòng nhạt, không chiếm nguyên một thẻ.

**Blocked by:** 01, 02

**Model:** sonnet - nhiều component mới cùng các trạng thái hiển thị

**Status:** done

- [x] Tiêu đề trang là nhãn buổi đánh từ API (ticket 01). Câu mô tả kiểu "mỗi dòng là Tên - Class - Team" bị bỏ; nếu cần mô tả thì là câu cho người dùng.
- [x] Nút "Nộp POV" (primary) ở đầu màn mở dialog chứa form nộp hiện có, theo mẫu dialog mutation của app. Nộp xong dialog đóng; cảnh báo "đã lưu nhưng chưa đăng Discord" vẫn hiện rõ (trong dialog hoặc toast cảnh báo), lỗi từ server vẫn ở trong form.
- [x] Hàng POV là một component riêng, dùng lại được ở "POV của tôi" (ticket 05): `GuildClassIcon`, tên, chip team (ticket 02), dấu "của tôi", badge trạng thái. Badge dùng `status-badge` với tone khác nhau cho "Admin đã ẩn", "Đã bị thay", "Đã xoá", không phải ba badge xám giống nhau.
- [x] Cả hàng là một link duy nhất (không lồng link), có hover, focus ring và vùng bấm tối thiểu 44px.
- [x] Trận không có POV hiện một dòng muted "Trận N · chưa có POV".
- [x] Trạng thái loading là skeleton có hình dạng giống hàng thật; lỗi dùng trạng thái lỗi chung của app.
- [ ] Kiểm tra trên app thật ở desktop và phone (390px): không tràn, hàng đọc được. Ghi lại đã xem gì.
- [x] Test web: hàng POV (của tôi, ngoài đội hình, từng badge), trận trống, mở dialog nộp. `pnpm --filter web test`, typecheck và lint xanh.

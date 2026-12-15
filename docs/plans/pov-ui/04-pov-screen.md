# 04: Làm lại màn xem một POV

Spec: [`docs/specs/pov.md`](../../specs/pov.md). Decision log: [`docs/decisions/pov.md`](../../decisions/pov.md), entry 2026-12-16 (entry mới nhất thắng spec). Rule: `.claude/rules/web/display.md`, `components.md`, `interaction.md`.

**What to build:** Màn mở từ nút "Xem POV" trên Discord. Tiêu đề trang cho biết đây là POV của trận nào (nhãn kiểu "GW 13/12 · trận 2"), trình phát video là thứ nổi bật nhất. Ngay dưới trình phát là một thanh: bên trái là người nộp (avatar class, tên, chip team), bên phải là các nút Insight và Ẩn/Hiện lại ở dạng nhẹ; nút Xoá của người nộp tách riêng, màu destructive. Link không phải YouTube hiện một khối rõ ràng có nút "Mở link". Khi POV đã bị ẩn, xoá hoặc thay, màn hiện một khối trạng thái có icon và câu giải thích, kèm nút về ngày đánh (và nút "Xem POV đang hiện" khi bị thay).

**Blocked by:** 01, 02

**Model:** sonnet - bố cục mới, dùng lại hàng người nộp và chip team

**Status:** done

- [x] Tiêu đề trang lấy nhãn trận từ dữ liệu ngày đã có (query chi tiết ngày theo `sessionId` của POV và hàm format nhãn trận dùng chung), không đổi schema mở POV. Mở POV vẫn chỉ ghi đúng một lượt xem.
- [x] Trình phát YouTube full width, tỉ lệ 16:9, góc theo radius container. Link khác: khối có tên miền của link và nút "Mở link" mở tab mới.
- [x] Thanh người nộp và nút dưới trình phát; trên phone các nút xuống dòng gọn, không tràn.
- [x] Insight, Ẩn/Hiện lại và Xoá giữ nguyên quyền hiện tại (Insight cho người nộp và Admin, Ẩn cho Admin, Xoá cho người nộp) và giữ dialog xác nhận xoá.
- [x] Admin xem POV không phải VISIBLE thấy badge trạng thái cùng tone với ticket 03.
- [x] Màn đóng (HIDDEN, DELETED, REPLACED) dùng khối trạng thái có icon, không phải một dòng chữ trơn.
- [x] Link "Về các POV của ngày này" thành nút quay lại ở đầu nội dung.
- [ ] Kiểm tra trên app thật ở desktop và phone (390px). Ghi lại đã xem gì.
- [x] Test web: YouTube, link khác, từng màn đóng, nút theo vai trò, mở một lần. `pnpm --filter web test`, typecheck và lint xanh.

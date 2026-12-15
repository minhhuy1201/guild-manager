# 05: "POV của tôi" dùng cùng hàng POV

Spec: [`docs/specs/pov.md`](../../specs/pov.md). Decision log: [`docs/decisions/pov.md`](../../decisions/pov.md), entry 2026-12-16 (entry mới nhất thắng spec).

**What to build:** Tab "Của tôi" ở trang POV trông giống màn ngày: mỗi POV của mình là một hàng POV (component của ticket 03), có nhãn trận ở dòng phụ, badge "Admin đã ẩn" khi bị ẩn, và nút xoá ở cuối hàng. POV bị ẩn không mở được nhưng vẫn xoá được, như hiện tại.

**Blocked by:** 03

**Model:** haiku - 1-2 file, theo component hàng POV của ticket 03, không thêm logic

**Status:** done

- [x] Danh sách "Của tôi" dùng component hàng POV của ticket 03, thêm nhãn trận và nút xoá.
- [x] POV bị ẩn: hàng không phải link, có badge, vẫn có nút xoá.
- [x] Trạng thái rỗng giữ câu "Bạn chưa nộp POV nào." với icon.
- [x] Test "POV của tôi" hiện có cập nhật theo giao diện mới và vẫn xanh. `pnpm exec vitest run features/pov` (37/37), `pnpm typecheck` và eslint trên các file đã đổi xanh.

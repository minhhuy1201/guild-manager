# 07: Ẩn, xoá và "POV của tôi"

Spec: [`docs/specs/pov.md`](../../specs/pov.md). Sketch (hợp đồng): [`architecture.md`](architecture.md). Decision log: [`docs/decisions/pov.md`](../../decisions/pov.md) (entry mới nhất thắng spec). Thuật ngữ: [`GLOSSARY.md`](../../../GLOSSARY.md) mục POV.

**What to build:** Admin ẩn và hiện lại một POV trên trang POV. Admin vẫn thấy POV đã ẩn, đã xoá, đã thay, kèm nhãn. Người nộp xoá POV của mình (xoá mềm, log giữ nguyên). Trên trang `/pov`, bộ lọc "POV của tôi" đổi danh sách thành các POV đang hiện của chính mình qua mọi ngày đánh, mới nhất ở trên. Mỗi dòng "<nhãn trận> · trận N - Team" có nút xoá. POV bị Admin ẩn hiện nhãn "Admin đã ẩn", vẫn xoá được nhưng không mở được link.

**Blocked by:** 04

**Model:** sonnet - luật quyền mới và UI

**Status:** done

- [x] `PovService.remove` (chỉ người nộp, `DELETED`), `setHidden` (chỉ Admin, ghi `hiddenAt` và `hiddenById`, hiện lại thì xoá hai trường), `listMine`.
- [x] Endpoint `DELETE /povs/:id`, `PUT /povs/:id/hidden`, `GET /povs/mine` trên `PovController`.
- [x] Các danh sách ở ticket 04 đúng luật thấy được: thành viên không thấy POV đã ẩn hoặc đã gỡ, Admin thấy tất cả kèm nhãn.
- [x] Web: nút ẩn và hiện lại (Admin), nút xoá có xác nhận (người nộp), bộ lọc "POV của tôi" theo `.claude/rules/web/interaction.md`.
- [x] Nộp lại sau khi xoá tạo POV mới, Insight từ 0 (đã có từ ticket 02, cần một test xác nhận).
- [x] Test service, controller và web cho từng quyền và từng nhãn.
- [x] `pnpm --filter api test`, `pnpm --filter web test`, `typecheck`, `lint` xanh.

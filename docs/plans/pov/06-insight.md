# 06: Insight

Spec: [`docs/specs/pov.md`](../../specs/pov.md). Sketch (hợp đồng): [`architecture.md`](architecture.md). Decision log: [`docs/decisions/pov.md`](../../decisions/pov.md) (entry mới nhất thắng spec). Thuật ngữ: [`GLOSSARY.md`](../../../GLOSSARY.md) mục POV.

**What to build:** Người nộp và Admin bấm "Insight" (trên tin Discord, hoặc trên trang một POV trên web) để xem ai đã xem POV đó. Mỗi người xem một dòng, gồm tên, số lần xem và lần xem gần nhất, mới nhất ở trên. Trên Discord câu trả lời là ephemeral. Người khác bấm thì nhận câu báo không có quyền; trên web họ không thấy nút.

**Blocked by:** 03, 04

**Model:** sonnet - quyền mới, custom id mới và UI trên hai phía

**Status:** done

- [x] `PovService.insight`: gom `PovView` theo `viewerId` và lấy tên lần gần nhất. `ForbiddenException` nếu không phải người nộp hoặc Admin. Insight của POV đã bị thay vẫn đọc được (log cũ).
- [x] `GET /povs/:id/insight` trên `PovController`.
- [x] `encodePovInsightId` và `decodePovInsightId` trong `custom-id.ts`, cùng nhánh trong `interaction-router`. Custom id cũ hoặc hỏng thì trả câu rõ ràng, không crash.
- [x] Tin POV (`pov-message`) có thêm nút Insight. Câu trả lời Insight dựng bằng hàm thuần, cắt theo `message-limits`.
- [x] Web: nút "Insight" trên trang một POV, chỉ hiện cho người nộp và Admin, mở bảng tóm tắt.
- [x] Test: service (gom, quyền), router (có quyền, không quyền, id hỏng), web (nút theo quyền, bảng).
- [x] `pnpm --filter api test`, `pnpm --filter web test`, `typecheck`, `lint` xanh.

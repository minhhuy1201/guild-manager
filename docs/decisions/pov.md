# Decision log: POV

Spec: [`docs/specs/pov.md`](../specs/pov.md). Mỗi quyết định sau khi spec được duyệt là một entry mới bên dưới; entry mới nhất thắng.

## 2026-12-16 - Làm lại giao diện POV, thêm field hiển thị

- **Decided by:** user
- **Decision:** Làm lại giao diện POV trên web và tin Discord theo kết quả review UI (plan: `docs/plans/pov-ui/`). `PovDaySummary` có thêm `label` (do backend dựng, như mọi buổi đánh khác) và `matchCount`. `Pov` lưu thêm `teamNumber` (nullable, chụp lúc nộp cạnh `teamName`), `PovRow` trả `teamNumber`; web tô màu team bằng `resolveTeamColor`. Tin POV và trả lời Insight trên Discord chuyển sang embed.
- **Reason:** Màn POV đang là chữ trơn, tự ghép tên buổi đánh ở frontend (trái rule `SessionLabel`), không giống phần còn lại của app. Màu team không trả từ API được vì màu mặc định theo số team do web giữ, `TeamColorChoice` chỉ có hàng khi Manager chọn màu, nên lưu `teamNumber` thay cho `teamColor`.
- **Changes:** Spec mục hiển thị POV (dòng "Tên - Class - Team", tin Discord một dòng chữ); sketch `docs/plans/pov/architecture.md` §3 (`PovDaySummary`, `PovRow`); ticket `docs/plans/pov/02` (cột của `Pov`).

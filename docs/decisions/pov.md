# Decision log: POV

Spec: [`docs/specs/pov.md`](../specs/pov.md). Mỗi quyết định sau khi spec được duyệt là một entry mới bên dưới; entry mới nhất thắng.

## 2026-12-16 - Làm lại giao diện POV, thêm field hiển thị

- **Decided by:** user
- **Decision:** Làm lại giao diện POV trên web và tin Discord theo kết quả review UI (plan: `docs/plans/pov-ui/`). `PovDaySummary` có thêm `label` (do backend dựng, như mọi buổi đánh khác) và `matchCount`. `Pov` lưu thêm `teamNumber` (nullable, chụp lúc nộp cạnh `teamName`), `PovRow` trả `teamNumber`; web tô màu team bằng `resolveTeamColor`. Tin POV và trả lời Insight trên Discord chuyển sang embed.
- **Reason:** Màn POV đang là chữ trơn, tự ghép tên buổi đánh ở frontend (trái rule `SessionLabel`), không giống phần còn lại của app. Màu team không trả từ API được vì màu mặc định theo số team do web giữ, `TeamColorChoice` chỉ có hàng khi Manager chọn màu, nên lưu `teamNumber` thay cho `teamColor`.
- **Changes:** Spec mục hiển thị POV (dòng "Tên - Class - Team", tin Discord một dòng chữ); sketch `docs/plans/pov/architecture.md` §3 (`PovDaySummary`, `PovRow`); ticket `docs/plans/pov/02` (cột của `Pov`).

## 2026-12-16 - Backend dựng tên trận cho từng POV, bỏ matchCount thừa ở chi tiết ngày

- **Decided by:** user (giao quyền: nhờ xử lý hết findings của review rồi mở PR, không ngồi duyệt từng cái)
- **Decision:** `PovRow` có thêm `matchLabel` (ví dụ "GW 13/12 · trận 2") do backend dựng bằng `formatPovMatchLabel`; web chỉ hiển thị, không tự ghép tên trận, và màn xem POV không gọi thêm query chi tiết ngày chỉ để lấy tiêu đề. `PovDayDetail` bỏ `matchCount` riêng vì `day.matchCount` đã có.
- **Reason:** Rule hiển thị cấm ghép tên buổi đánh ở frontend; hai giá trị `matchCount` phải giữ bằng nhau bằng tay.
- **Changes:** Sketch `docs/plans/pov/architecture.md` §3 (`PovRow`, `PovDayDetail`); ticket `docs/plans/pov-ui/04` (tiêu đề lấy từ dữ liệu ngày qua query chi tiết ngày).

## 2026-12-16 - Ngày chỉ đánh một trận thì nhãn trận bỏ "trận 1"

- **Decided by:** user
- **Decision:** `formatPovMatchLabel` nhận thêm `matchCount` của ngày đánh. Ngày có một trận thì nhãn chỉ là "GW 13/12" (hoặc "Scrim 10/12"), không thêm "· trận 1"; ngày hai trận giữ "GW 13/12 · trận 2". Nhãn này dùng chung cho gợi ý `/pov`, tin POV trên Discord và danh sách "POV của tôi" trên web.
- **Reason:** "trận 1" ở ngày chỉ có một trận làm người chơi tưởng còn trận 2, dễ hiểu lầm khi chọn trận.
- **Changes:** Spec `docs/specs/pov.md` (user story 2 và các dòng "<nhãn trận> · trận N"); sketch `docs/plans/pov/architecture.md` §3 (`PovMatchChoice.label`).

## 2026-12-17 - Danh sách ngày đánh và "POV của tôi" phân trang và lọc ở server

- **Decided by:** user
- **Decision:** Danh sách ngày đánh và "POV của tôi" chuyển sang contract danh sách phân trang dùng chung, lọc và cắt trang ở server; tab, trang và bộ lọc nằm trên URL. Chi tiết trong spec `docs/specs/paged-list.md`.
- **Reason:** Danh sách ngày đánh tăng mỗi tuần; trả mảng trơn rồi vẽ hết không tìm được ngày cần xem.
- **Changes:** Spec `docs/specs/pov.md` user story 13 (danh sách ngày đánh nay có trang và bộ lọc) và 17 ("POV của tôi" nay có trang và lọc loại buổi); sketch `docs/plans/pov/architecture.md` §3 (hai endpoint trả trang thay vì mảng).

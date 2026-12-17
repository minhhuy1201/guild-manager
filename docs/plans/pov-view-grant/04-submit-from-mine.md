# 04: Nộp POV từ tab "Của tôi"

Spec: [`docs/specs/pov-view-grant.md`](../../specs/pov-view-grant.md) · Sketch: [`architecture.md`](architecture.md) · Decision log: [`docs/decisions/pov-view-grant.md`](../../decisions/pov-view-grant.md) (tạo khi có quyết định đầu tiên)

**What to build:** Ai đăng nhập cũng thấy nút "Nộp POV" ở tab "Của tôi" trên `/pov`. Bấm vào thì mở hộp thoại cho chọn một trận trong các trận gần đây (cùng nhãn "GW 13/12 · trận 2" như `/pov` trên Discord), dán link, rồi nộp. Trang POV của một ngày không còn nút nộp, nên trên web chỉ có một chỗ nộp.

**Blocked by:** None (can start immediately)

**Model:** sonnet - thêm endpoint mới và chuyển một type qua mạng vào `packages/shared`

**Status:** done

- [x] `povMatchChoiceSchema` và `PovMatchChoice` nằm trong `packages/shared`; `PovService` và lệnh `/pov` dùng type này, bỏ interface riêng
- [x] `GET /povs/matches` trả các trận gần đây như `recentMatches('')`, ai đăng nhập và có member row cũng gọi được; test controller POV
- [x] Hộp thoại nộp POV tự tải danh sách trận, chọn một, dán link, gửi qua endpoint nộp POV hiện có; luật nộp không đổi; lỗi từ server hiện như hiện nay
- [x] Nút "Nộp POV" ở tab "Của tôi"; nộp xong danh sách "Của tôi" có POV mới
- [x] Trang của một ngày không còn nút nộp
- [x] Bảng endpoint trong README của `apps/api` có dòng `GET /povs/matches` nếu bảng đó liệt kê route POV
- [x] Test component web cho nút và hộp thoại (prior art: test hộp thoại nộp POV hiện có)
- [x] Typecheck và test `@guild/shared`, `api`, `web` xanh

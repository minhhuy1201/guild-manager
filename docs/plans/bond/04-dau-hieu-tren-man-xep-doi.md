# 04: Dấu hiệu Bond trên màn xếp đội hình

Spec: [`docs/specs/bond.md`](../../specs/bond.md) · Phác thảo: [`00-design-sketch.md`](00-design-sketch.md) ·
Nhật ký quyết định: `docs/decisions/bond.md` (có thể chưa tồn tại)

Bản thử (tên giả, không lưu gì) chạy ở `/xep-team?ntk=A` trên dev server, code trong thư mục `prototype-bond` của
feature team-builder cùng vài dòng đánh dấu `PROTOTYPE (bond)` hoặc import từ thư mục đó.

**What to build:** người xếp đội hình mở một ngày chưa đánh và thấy, bằng dữ liệu thật: icon trên thẻ có Bond, thẻ sáng
và dây trong đội khi hai người chung đội, tooltip ghi từng người kia đang ở đâu, và nút "Ẩn Nhất Tuyến Khiên" tắt tất
cả. Giao diện theo bản được chọn ở ticket 03. Viết lại cho tử tế, không chuyển thẳng code bản thử vào. Dây khi rê và
kéo thuộc ticket 05.

**Blocked by:** 01, 03

**Model:** sonnet - có logic gom nhóm và một route đọc mới.

**Status:** done

- [x] `GET /bonds` cần `TEAM_BUILDER`, chỉ trả cặp mà cả hai người đang thuộc Guild đang mở; test phủ Guild khác và
      người không có quyền.
- [x] Chỉ mục Bond là hàm thuần, test phủ: hai cặp trong một đội, nhóm ba người, ba nhóm, cặp khác đội, cặp còn trong
      danh sách chưa xếp, ô trống.
- [x] Dấu hiệu tính theo đội hình đang hiện, kể cả bản nháp chưa lưu, và theo trận đang mở.
- [x] Tooltip ghi tên đội, "chưa xếp" hoặc "không tham gia ngày này".
- [x] Ngày chưa đánh vẫn hiện sau khi đã gửi Discord. Ngày đã đánh không có dấu hiệu nào và không có nút.
- [x] Nút đứng cạnh các tab trận, có cả ở Toàn màn hình; lựa chọn giữ nguyên khi đổi ngày, đổi trận, vào ra Toàn màn hình.
- [x] Không tải được Bond: vẫn xếp và lưu được, có báo lỗi.
- [x] Ảnh gửi Discord không có dấu hiệu nào, có test giữ điều này.
- [x] Thẻ vừa có Bond vừa báo nghỉ vẫn đọc ra là đã báo nghỉ.

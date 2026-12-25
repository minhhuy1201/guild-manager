# Nhật ký quyết định: Bond

## 2026-12-25 - Giao diện màn xếp đội hình theo bản A1 "Dây đi rãnh"

- **Decided by:** user (chủ app)
- **Decision:** Dùng bản A1 của bản thử (`/xep-team?ntk=A1`). Dây khi rê và kéo đi vuông góc, bo góc, trong khe cột và dưới đầu đội, không đè lên tên, có chấm cắm ở mép thẻ. Trong một đội, làn của các nhóm cách xa nhau hơn: nét liền, nét đôi, nét chấm; nút thắt tròn, vuông, thoi. Khi dấu hiệu Bond đang bật, ô ghi chú trống thu hẹp để nhường chỗ cho tên, và rộng lại khi được chọn hoặc có chữ. Hai nút ẩn giữ như spec.
- **Reason:** hết dây đè tên mà vẫn giữ đường nối spec yêu cầu.
- **Changes:** bổ sung mục "Màn xếp đội hình" của spec (hình dạng dây và ô ghi chú thu hẹp); không bỏ dòng nào.

## 2026-12-25 - Khi rê chuột, người cùng đội không có dây riêng

- **Decided by:** user (chủ app), qua việc chọn bản A1, bản thử có hành vi này
- **Decision:** Khi rê chuột, không vẽ thêm dây tới người cùng đội vì dây dọc mép trái đội đã nối họ; thẻ của họ vẫn nổi lên. Khi kéo, mọi người có Bond đều có dây.
- **Reason:** hai dây cho một cặp là lặp lại cùng một thông tin.
- **Changes:** spec mục "Màn xếp đội hình", "Dây nối: rê chuột vào thẻ, hoặc kéo thẻ, thì vẽ dây tới thẻ của từng người kia".

## 2026-12-25 - Quản lý khai hộ được

- **Decided by:** user (chủ app)
- **Decision:** Người sửa được hàng của một thành viên (theo luật Sửa thành viên hiện có) thì khai và gỡ được Bond thay họ, từ nút riêng ở mỗi hàng của bảng Quản lý thành viên. Hộp thoại có nút Lưu. Việc khai hộ được ghi vào Nhật ký; tự khai vẫn không ghi. Chi tiết ở `docs/specs/bond-on-behalf.md`.
- **Reason:** để người có quyền, Đương Gia và Admin khai thay thành viên.
- **Changes:** spec `docs/specs/bond.md`, mục "Trang điểm danh": "Mỗi người chỉ sửa Bond của mình. Quản lý không khai hộ được."; mục "Out of Scope": "Quản lý khai hộ".

## 2026-12-25 - Ô ghi chú trống giữ nguyên bề rộng khi bật dấu hiệu Bond

- **Decided by:** user (chủ app)
- **Decision:** Bỏ việc thu hẹp ô ghi chú trống. Từ `sm` trở lên, thẻ và ô ghi chú luôn chia 3:2, dù dấu hiệu Bond bật hay tắt.
- **Reason:** chỉ hàng chưa có ghi chú bị giãn thẻ, nên các hàng lệch nhau và trông như lỗi. Dấu hiệu Bond không chiếm chỗ của tên.
- **Changes:** thay câu "ô ghi chú trống thu hẹp để nhường chỗ cho tên" trong mục "Giao diện màn xếp đội hình theo bản A1" ở trên.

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

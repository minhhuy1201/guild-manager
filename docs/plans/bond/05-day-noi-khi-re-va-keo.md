# 05: Dây nối khi rê chuột và khi kéo

Spec: [`docs/specs/bond.md`](../../specs/bond.md) · Phác thảo: [`00-design-sketch.md`](00-design-sketch.md) ·
Nhật ký quyết định: `docs/decisions/bond.md` (có thể chưa tồn tại)

Bản thử (tên giả, không lưu gì) chạy ở `/xep-team?ntk=A` trên dev server, code trong thư mục `prototype-bond` của
feature team-builder cùng vài dòng đánh dấu `PROTOTYPE (bond)` hoặc import từ thư mục đó.

**What to build:** rê chuột vào một thẻ, hoặc kéo thẻ, thì có dây tới từng người có Bond ở đội khác hay trong danh sách
chưa xếp, và thẻ của họ nổi lên. Khi kéo, dây đi theo thẻ. Nút "Ẩn dây nối" tắt riêng phần này. Giao diện theo bản
được chọn ở ticket 03. Xong thì gỡ toàn bộ bản thử. Tính năng cần chạy thử production build của web một lần ở cuối.

**Blocked by:** 04

**Model:** sonnet - đo vị trí phần tử và phối hợp với kéo thả.

**Status:** done

- [x] Rê chuột làm nổi thẻ của mọi người có Bond với thẻ đó; rời chuột thì hết. Có test.
- [x] Không vẽ dây tới thẻ bị cuộn khuất, bị bộ lọc ẩn, hoặc nằm trong hàng đội đang gập.
- [x] Dây không nhận chuột: kéo thả và bấm vào mọi thứ bên dưới vẫn như cũ. Dây nằm dưới hộp thoại và popover.
- [x] Vòng lặp vẽ chỉ chạy khi đang có dây trên màn hình, và dừng hẳn khi hết.
- [x] "Ẩn dây nối" chỉ tắt dây khi rê và kéo; icon, thẻ sáng, dây trong đội, tooltip vẫn còn. Nút không hiện khi "Ẩn
      Nhất Tuyến Khiên" đang bật. Có test.
- [x] Tôn trọng `prefers-reduced-motion`.
- [x] Kiểm tay trên trình duyệt và ghi lại kết quả: lưới thường, Toàn màn hình, đang cuộn, đang kéo, nền sáng, nền tối.
- [x] Không còn thư mục bản thử, tham số `ntk`, hay dòng nào nhắc tới bản thử trong code. (Thư mục chưa từng được commit; bản local chờ chủ app xoá.)

# 01: Khai Nhất Tuyến Khiên trên web

Spec: [`docs/specs/bond.md`](../../specs/bond.md) · Phác thảo: [`00-design-sketch.md`](00-design-sketch.md) ·
Nhật ký quyết định: `docs/decisions/bond.md` (có thể chưa tồn tại)

**What to build:** ở trang điểm danh, cạnh "Xin nghỉ phép" và "Tự động điểm danh", thành viên bấm "Khai Nhất Tuyến
Khiên" để mở hộp thoại: danh sách Bond hiện có, ô tìm và chọn thành viên cùng Guild, nút gỡ cho từng người. Mỗi lần
thêm hoặc gỡ được lưu ngay. A khai B thì B mở hộp thoại cũng thấy A, và bên nào cũng gỡ được. Ticket này gồm bảng dữ
liệu, module API và phần web theo bản phác thảo.

Working tree đang chứa bản thử giao diện của team-builder (xem ticket 03). Không sửa, không stage phần đó ở ticket này.
Sau khi đổi `packages/shared` phải khởi động lại container API thì API đang chạy mới thấy schema mới.

**Blocked by:** None (can start immediately)

**Model:** opus - thêm bảng `Bond` bằng migration Prisma.

**Status:** done

- [x] Bảng `Bond` theo bản phác thảo; migration tạo ở local bằng `prisma:migrate`, có thêm tay `CHECK` giữ thứ tự hai
      id (`COLLATE "C"`) và dòng bật Row Level Security. Không chạy gì lên production.
- [x] Test service: A khai thì B thấy; khai trùng và khai ngược chiều vẫn là một cặp; người không khai gỡ được; gỡ
      cặp không có là thành công; khai chính mình trả 400; người ngoài Guild hoặc không tồn tại trả 404 và không lưu
      gì; một người chuyển Guild thì cặp ẩn với cả hai, quay lại thì hiện lại.
- [x] Người gọi không có nhân vật nhận 404 như Auto-attend. Ba route `/bonds/me` không ghi nhật ký.
- [x] Response không lộ `discordId` hay cột nào ngoài `OwnBond`.
- [x] Hộp thoại: test phủ danh sách rỗng, thêm, gỡ, đang tải, lỗi API hiện nguyên văn. Ô chọn không có chính mình và
      người đã có Bond.
- [x] Nút không hiện khi đang xem Guild khác, cùng điều kiện với hai nút bên cạnh. Tài khoản không có nhân vật thì
      không thấy nút.
- [x] Sơ đồ mô hình dữ liệu trong `docs/architecture.md` §5 có `Bond`.

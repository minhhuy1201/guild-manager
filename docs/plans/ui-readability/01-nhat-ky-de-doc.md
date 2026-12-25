# 01: Nhật ký đọc được bằng tiếng Việt

Spec: [`00-overview.md`](00-overview.md)

**What to build:** Đương Gia mở `/nhat-ky` và hiểu ngay ai đã làm gì. Cột "Hành động" ghi "Sửa thành viên" thay vì chỉ
có `PATCH /api/characters/:id`. Các dòng nhóm theo ngày. Mở "Chi tiết" của một lần sửa thành viên thì thấy từng mục đã
đổi, ví dụ "Vai trò: Thành viên, thành Quản lý", thay vì phải tự so hai khối JSON.

Quyết định:

- Vẫn là bảng, không đổi sang timeline.
- Nhãn tiếng Việt là chữ chính. Chuỗi gốc vẫn hiện nhỏ bên dưới, vì ô lọc "Hành động" tìm trên chuỗi gốc. `targetId`
  chuyển vào "Chi tiết".
- Bảng nhãn là một hàm thuần trong `features/audit/lib/`, tra theo đúng chuỗi `action`. Chuỗi web có dạng
  `<METHOD> /api/<route như viết trong controller>`; lấy danh sách từ các decorator `@Post`, `@Put`, `@Patch`, `@Delete`
  trong `apps/api/src/modules/**/*.controller.ts`. Hành động của bot và "Chuyển bang..." đã là tiếng Việt hoặc là tên
  lệnh (`/thong-bao`), giữ nguyên.
- Không có nhãn (route mới, hoặc một `GET` bị từ chối) thì hiện chuỗi gốc một lần, không báo lỗi.
- Ngày tính theo giờ Việt Nam. Tiêu đề ngày là một hàng trong bảng, trải hết các cột: "Hôm nay", "Hôm qua", còn lại là
  `dd/mm/yyyy`. Dưới tiêu đề ngày, cột "Lúc" chỉ còn giờ.
- `before` và `after` có kiểu `unknown`: đọc qua `memberSnapshotSchema` (và mảng tên cho Bond). Không khớp thì quay về
  khối JSON như hiện nay. "Dữ liệu gửi lên" vẫn là JSON.

**Blocked by:** None (can start immediately)

**Model:** sonnet - có luật nhóm ngày và so sánh trước/sau, sửa hơn hai file.

**Status:** done

- [ ] Test: route có nhãn hiện nhãn kèm chuỗi gốc; route lạ chỉ hiện chuỗi gốc, một lần.
- [ ] Mọi route ghi trong controller của API đều có nhãn, trừ route của `auth` và `discord/interactions`. Báo cáo ghi rõ
      cách đã đối chiếu.
- [ ] Test: hai dòng cùng ngày Việt Nam chung một tiêu đề, kể cả khi khác ngày UTC; "Hôm nay" và "Hôm qua" đúng quanh
      nửa đêm Việt Nam.
- [ ] Test: sửa thành viên chỉ liệt kê mục đã đổi, dùng nhãn tiếng Việt cho vai trò, lưu phái, quyền và lệnh.
- [ ] Test: tạo thành viên (`before` null) và xoá thành viên (`after` null) hiện đủ thông tin, không lỗi.
- [ ] Test: đổi Bond hiện tên được thêm và tên bị gỡ.
- [ ] Test: dữ liệu không khớp schema vẫn hiện JSON.
- [ ] Trạng thái tải, lỗi, trống và phân trang chạy như cũ.

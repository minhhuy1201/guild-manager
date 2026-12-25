# 02: Nhật ký ghi tên trước và sau khi khai hộ

Spec: [`docs/specs/bond-on-behalf.md`](../../specs/bond-on-behalf.md), mục "Nhật ký" · Nhật ký quyết định:
[`docs/decisions/bond.md`](../../decisions/bond.md)

**What to build:** mở một dòng khai hộ ở trang Nhật ký thì thấy, ngoài dữ liệu gửi lên, tên những người có Bond với
thành viên đó trước và sau khi lưu. Người đọc không phải tra id.

Hiện phần "Trước" và "Sau" của Nhật ký chỉ nhận ảnh chụp của một thành viên (`MemberChange`). Cho nó nhận thêm một
loại thay đổi thứ hai: danh sách tên người có Bond. Cột trong database là JSON và trang Nhật ký in JSON ra nguyên văn,
nên không cần migration và không cần màn hình mới. Làm theo cách route Sửa thành viên đang báo thay đổi cho bộ ghi
Nhật ký (`auditChange`, `ReportChange`).

**Blocked by:** 01 - Khai hộ Bond từ bảng Quản lý thành viên

**Model:** sonnet - mở rộng kiểu dữ liệu dùng chung của Nhật ký, không có migration.

**Status:** done

- [x] Khai hộ thành công thì dòng Nhật ký có danh sách tên trước và sau, xếp theo tên. Test phủ: thêm, gỡ, và cả hai
      trong một lần lưu.
- [x] Danh sách trước và sau được đọc trong cùng transaction với lần ghi.
- [x] Trước hoặc sau không có Bond nào thì hiện danh sách rỗng, không phải mất hẳn khối "Trước" hoặc "Sau".
- [x] Người quản lý lưu ở hàng của chính mình vẫn không có dòng Nhật ký.
- [x] Lần lưu bị từ chối không ghi danh sách trước và sau.
- [x] Dòng Nhật ký của thêm, sửa và xoá thành viên giữ nguyên nội dung như trước.
- [x] Test trang Nhật ký: một dòng khai hộ hiện tên ở khối "Trước" và "Sau".

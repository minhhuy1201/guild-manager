# 06: Tab Nghỉ phép báo lỗi và cho thử lại

Spec: [`00-overview.md`](00-overview.md)

**What to build:** trong `/thiet-lap`, tab Nghỉ phép tải lỗi thì hiện câu lỗi kèm "Thử lại". Hiện nay khung chờ đứng
mãi. Khi chưa ai khai nghỉ, tab hiện `EmptyState` giống các màn khác thay cho một dòng chữ trơn.

Quyết định:

- Theo mẫu bảng chung: `combineQueries` cộng `TableBodyState` trong `DataTableFrame`.
- Gộp cả danh sách nghỉ và danh sách thành viên, danh sách nghỉ đứng trước. Thiếu thành viên thì bảng chỉ còn dấu gạch
  ở cột tên, nên cũng là lỗi.
- Câu lỗi dự phòng: "Không tải được danh sách nghỉ phép."
- Nút "Khai hộ" vẫn hiện ở mọi trạng thái như hiện nay.

**Blocked by:** None (can start immediately)

**Model:** sonnet - sửa một lỗi, cần test đỏ trước.

**Status:** done

- [ ] Test đỏ trước khi sửa: tải danh sách nghỉ lỗi thì có câu lỗi và "Thử lại"; bấm thì gọi lại.
- [ ] Test: tải danh sách thành viên lỗi cũng vậy.
- [ ] Test: chưa có ai nghỉ thì hiện "Chưa có ai khai nghỉ." qua `EmptyState`.
- [ ] Khai hộ, huỷ và cột "Người khai" chạy như cũ.

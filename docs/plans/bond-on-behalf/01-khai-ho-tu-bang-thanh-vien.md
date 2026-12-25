# 01: Khai hộ Bond từ bảng Quản lý thành viên

Spec: [`docs/specs/bond-on-behalf.md`](../../specs/bond-on-behalf.md) · Luật gốc của Bond:
[`docs/specs/bond.md`](../../specs/bond.md) · Nhật ký quyết định: [`docs/decisions/bond.md`](../../decisions/bond.md)

**What to build:** ở bảng Quản lý thành viên, mỗi hàng người xem được sửa có thêm nút "Nhất Tuyến Khiên của <tên>",
đứng trước nút Sửa. Nút mở hộp thoại Bond của thành viên đó: thêm người, gỡ người, hoàn tác, rồi bấm Lưu. API đọc và
lưu tự kiểm quyền theo đúng luật Sửa thành viên.

Hình dạng API đã chốt:

- `GET /bonds/members/:id` và `PATCH /bonds/members/:id`, thành viên thuộc Guild đang mở, cần Capability `MEMBERS`.
  Tham số phải tên là `id`, vì Nhật ký lấy người được sửa từ tham số đó.
- Body của `PATCH` là `{ add: string[], remove: string[] }`. Cả hai route trả về danh sách `OwnBond`.
- Module thành viên vẫn là nơi duy nhất giữ luật "ai được sửa hàng nào" (`memberWriteDenial`). Module Bond hỏi qua
  service công khai của module đó, không chép lại luật và không tự đọc bảng thành viên để xét quyền.

Bản thử của giao diện đã chọn nằm ở `apps/web/features/members/prototype-bond/` (git bỏ qua, chỉ có trên máy chủ
app): xem `VariantC` và `PrototypePicker` để lấy bố cục và câu chữ. Đây là code tạm, viết lại chứ không chuyển
sang. Ô chọn thành viên dùng chung cần nhận nhãn riêng ("Thêm người"). Nếu thư mục này không còn, làm theo mục "Giao
diện" của spec.

Sau khi đổi `packages/shared` phải build lại gói đó và khởi động lại container API thì API đang chạy mới thấy schema mới.

**Blocked by:** None (can start immediately)

**Model:** sonnet - thêm API và luật quyền, không có migration.

**Status:** done

- [x] Test quyền, cho cả đọc và lưu: Admin mở được mọi hàng; Đương Gia bị 403 ở hàng của Admin và Đương Gia; Quản lý có
      `MEMBERS` chỉ mở được hàng của Bang chúng; không có `MEMBERS` thì 403; thành viên của Guild khác hoặc không tồn
      tại thì 404.
- [x] Quản lý khai hộ được cho một Bang chúng với **người kia** là Quản lý, Đương Gia hoặc Admin cùng Guild.
- [x] Test lưu: thêm và gỡ trong cùng một lần; thêm Bond đã có và gỡ Bond không còn là thành công; thêm chính thành viên
      đó trả 400; một id nằm ở cả hai danh sách trả 400; thêm người ngoài Guild trả 404. Mọi lần bị từ chối đều không
      lưu gì, kể cả phần gỡ.
- [x] Phần thêm và phần gỡ nằm trong một transaction. Bond được khai sau khi hộp thoại mở vẫn còn sau khi lưu.
- [x] Lưu cho người khác thì có một dòng Nhật ký mang id của thành viên được sửa. Lưu ở hàng của chính mình thì không có.
- [x] Test tích hợp với PostgreSQL thật, cạnh test Bond hiện có: hai route chỉ thấy Guild đang mở.
- [x] Test web: nút hiện đúng ở những hàng có nút Sửa; đang tải; tải lỗi có nút thử lại; danh sách rỗng; "sẽ thêm"; "sẽ
      gỡ"; hoàn tác cả hai; ô chọn không có chính thành viên đó và người đã có trong danh sách.
- [x] Test web khi lưu: gửi đúng hai danh sách, báo thành công và đóng; lỗi thì hộp thoại vẫn mở, giữ lựa chọn và hiện
      nguyên văn lý do; đóng khi chưa lưu thì không gửi gì và mở lại thấy danh sách gốc; chưa đổi gì mà bấm Lưu thì
      chỉ đóng, không gửi, không báo.
- [x] Sau khi lưu, danh sách Bond trên màn xếp đội hình và trang điểm danh được tải lại.
- [x] Hộp thoại tự khai trên trang điểm danh và bảng khai trên Discord không đổi hành vi.
- [x] Kiểm tay trên trình duyệt, ghi lại kết quả: hàng ba nút ở bề rộng 360px không tràn và bấm được từng nút; hộp thoại
      ở giao diện tối.
      Kết quả 2026-12-25, đạt: 360px ba nút không đè tên, giao diện tối, thêm, gỡ, Lưu, Nhật ký Trước/Sau; chưa xem bằng vai Quản lý và Đương Gia.
- [x] `docs/architecture.md` có hai route mới, và dòng mô tả module `bonds` cùng chú thích của controller không còn nói
      mỗi người chỉ khai được cho mình.
- [ ] Thư mục bản thử đã xoá, và không file nào còn nhắc tới nó.

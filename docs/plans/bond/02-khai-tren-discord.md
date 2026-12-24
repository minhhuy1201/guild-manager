# 02: Khai Nhất Tuyến Khiên trên Discord

Spec: [`docs/specs/bond.md`](../../specs/bond.md) · Phác thảo: [`00-design-sketch.md`](00-design-sketch.md) ·
Nhật ký quyết định: `docs/decisions/bond.md` (có thể chưa tồn tại)

**What to build:** dưới tin lịch tuần và tin nhắc điểm danh có nút thứ năm "💞 Khai Nhất Tuyến Khiên". Bấm vào mở tin
riêng chỉ người bấm thấy, gồm danh sách Bond hiện có, ô "Thêm người" (User Select, tối đa 25) và ô "Gỡ người" (String
Select từ danh sách hiện có). Chọn xong là lưu và bảng được viết lại. Đây là nút, không phải lệnh, nên không cần đăng
ký lại lệnh Discord.

**Blocked by:** 01

**Model:** sonnet - nhiều nhánh xử lý người không hợp lệ và một loại component mới.

**Status:** todo

- [ ] Hàng nút chung có đúng 5 nút ở cả hai loại tin.
- [ ] Bấm nút trả về tin riêng mới, không sửa tin công khai. Chọn trong bảng thì viết lại chính bảng đó.
- [ ] Ô "Thêm người" luôn trống khi mở. Ô "Gỡ người" không có khi chưa có Bond nào.
- [ ] Chọn lẫn người hợp lệ và không hợp lệ: người hợp lệ được lưu; người còn lại được liệt kê kèm lý do riêng cho
      từng trường hợp: chính mình, bot, chưa có trong app, khác Guild. Nhắc tới ai cũng không ping người đó.
- [ ] Người chưa gắn Discord ID (khai từ web) vẫn hiện trong danh sách và gỡ được.
- [ ] Trên 25 Bond: ô gỡ có 25 mục và bảng chỉ sang web cho phần còn lại.
- [ ] Người bấm chưa gắn nhân vật nhận câu từ chối giống các nút khác. `custom_id` lạ hoặc cũ không làm hỏng bot.
- [ ] Danh tính người bấm chỉ lấy từ interaction đã ký, không lấy từ `custom_id` hay giá trị ô chọn.
- [ ] Test ở bộ định tuyến tương tác và ở hàng nút phủ các ca trên.

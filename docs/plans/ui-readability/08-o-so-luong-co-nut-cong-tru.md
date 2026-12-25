# 08: Ô số lượng giải có nút trừ và cộng

Spec: [`00-overview.md`](00-overview.md)

**What to build:** khi tạo đợt đua mèo và khi thêm hoặc sửa hạng mục, ô "Số lượng" có nút − và +. Người dùng điện thoại
chỉnh số mà không cần mở bàn phím. Xoá trống ô thì ô để trống, không tự nhảy thành 0 như hiện nay.

Quyết định:

- Một component `QuantityField` trong `components/shared/`, bọc `@base-ui/react/number-field` đã có trong dự án. Không
  cài thêm gì.
- Nơi gọi vẫn giữ `quantity: number`. Component báo số mới khi ô có số hợp lệ; ô đang trống là chuyện riêng của component.
- Ô trống hoặc ngoài khoảng 1 đến `CAT_RACE_PRIZE_QUANTITY_MAX` thì form không gửi được, và không gửi âm thầm số cũ.
- Giữ nguyên tên đọc được: "Số lượng hạng mục N" ở form tạo, "Số lượng" ở hộp thoại hạng mục.
- Lưới của form tạo phải nới cột số lượng để đủ chỗ cho hai nút; dưới `sm` ô số lượng đã có dòng riêng.

**Blocked by:** None (can start immediately)

**Model:** sonnet - component mới dùng chung, có luật ô trống.

**Status:** done

- [ ] Test: − và + đổi số từng đơn vị, dừng ở 1 và ở số tối đa; hai nút có tên đọc được tiếng Việt.
- [ ] Test đỏ trước khi sửa: xoá trống ô thì ô trống, không thành 0, và không gửi được form.
- [ ] Test: gõ số trực tiếp vẫn được ở cả hai nơi.
- [ ] Hai nút từ 44px dưới `sm`. Hàng giải không tràn ngang ở 360px.
- [ ] `.claude/rules/web/components.md` có một dòng: nhập số lượng thì dùng `QuantityField`.

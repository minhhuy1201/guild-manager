# 02: Chọn khoảng ngày trong nhật ký

Spec: [`00-overview.md`](00-overview.md)

**What to build:** trên `/nhat-ky`, hai ô ngày của trình duyệt được thay bằng một nút "Khoảng ngày". Bấm vào có ba nút
nhanh "Hôm nay", "7 ngày", "30 ngày" và một lịch tiếng Việt để tự chọn. Ô `type="date"` hiện ngày theo ngôn ngữ trình
duyệt, nên cùng một ngày mỗi máy đọc một kiểu; `date-time-field.tsx` đã tránh nó vì lý do này.

Quyết định:

- Ghép từ `Popover` và `Calendar` có sẵn, theo cách chọn hai lần bấm của `leave-range-field.tsx`. Không sửa và không
  import file đó: nó thuộc feature khác và chặn ngày quá khứ, còn nhật ký chỉ cần ngày quá khứ.
- "7 ngày" là hôm nay và 6 ngày trước. "30 ngày" là hôm nay và 29 ngày trước. "Hôm nay" theo giờ Việt Nam.
- Không chọn được ngày tương lai.
- `from` và `to` trên địa chỉ giữ nguyên tên và định dạng. Link cũ chỉ có một đầu vẫn chạy và hiện "Từ dd/mm/yyyy" hoặc
  "Đến dd/mm/yyyy".
- Mỗi lần chọn chỉ gọi `onChange` một lần với cả `from` và `to`.

**Blocked by:** None (can start immediately)

**Model:** sonnet - component mới có luật chọn khoảng ngày.

**Status:** done

- [ ] Test: mỗi nút nhanh gửi đúng `from` và `to`, kể cả khi giờ máy đã sang ngày khác giờ Việt Nam.
- [ ] Test: bấm hai ngày trên lịch cho đúng khoảng; bấm ngày sau trước ngày đầu thì bắt đầu lại, không ra khoảng ngược.
- [ ] Test: link chỉ có `from` hoặc chỉ có `to` hiện đúng chữ.
- [ ] Có nút X xoá riêng khoảng ngày theo luật `FilterClearButton`; "Xoá bộ lọc" vẫn xoá hết.
- [ ] Nhãn nối đúng với nút. Dùng được bằng bàn phím. Không tràn ngang ở 360px.

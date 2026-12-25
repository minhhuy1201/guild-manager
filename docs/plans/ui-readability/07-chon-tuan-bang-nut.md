# 07: Lịch sử điểm danh chọn tuần bằng nút

Spec: [`00-overview.md`](00-overview.md)

**What to build:** trên `/lich-su-diem-danh`, ba tuần hiện thành ba nút cạnh nhau thay cho ô chọn. Người xem thấy đủ lựa
chọn và đổi tuần bằng một lần bấm.

Quyết định:

- Theo mẫu `features/settings/components/week-selector.tsx`: cùng khung, cùng kiểu nút đang chọn, xếp dọc trên điện
  thoại. Chép mẫu, không import vì file đó thuộc feature khác.
- Nút tuần đang mở ghi "Tuần này · <khoảng ngày>", hai nút kia chỉ ghi khoảng ngày.
- Bỏ nút X "Về tuần này": nút "Tuần này" luôn nằm sẵn đó.
- Bấm "Tuần này" gọi `setWeekStart(null)`, bấm tuần khác gọi `setWeekStart(week.weekStart)`.
- Ô "Ngày đánh" giữ nguyên là ô chọn vì số ngày thay đổi theo tuần.
- Tiêu đề "Tuần" không còn là nhãn của một ô nhập: dùng `FieldCaption`, và nhóm nút là `role="group"` có
  `aria-labelledby` trỏ tới tiêu đề đó.

**Blocked by:** None (can start immediately)

**Model:** haiku - hai file, theo mẫu `WeekSelector`, không thêm luật nghiệp vụ.

**Status:** done

- [ ] Test: hiện đủ các tuần, tuần đang xem có `aria-current`.
- [ ] Test: bấm tuần cũ thì đổi tuần; bấm "Tuần này" thì về mặc định.
- [ ] Các test cũ dựa vào ô chọn tuần được đổi theo cách bấm mới, không xoá hành vi nào khác.
- [ ] "Xoá bộ lọc" vẫn đưa tuần về tuần đang mở.

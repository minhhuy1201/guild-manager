# 05: Tuần chưa có trận thì chỉ đường tạo lịch

Spec: [`00-overview.md`](00-overview.md)

**What to build:** mở `/xep-team` khi tuần chưa có trận, người có quyền Lịch trận thấy nút "Tạo lịch đánh" dẫn sang
`/thiet-lap`. Người không có quyền đó chỉ thấy câu thông báo như hiện nay.

Quyết định:

- Dùng prop `action` có sẵn của `EmptyState` và link kiểu nút (`Link` với `buttonVariants`), không dùng `Button` bọc link.
- Kiểm quyền bằng `can(session, Capability.SCHEDULE)`. Đặt phần này trong một component con chỉ dựng ở nhánh trống, để
  các test khác của màn xếp team không phải mock thêm phiên đăng nhập.
- Dẫn tới `ROUTES.settings`, không cần tham số: tab Lịch trận là tab đầu với ai có quyền này.

**Blocked by:** None (can start immediately)

**Model:** sonnet - có nhánh theo quyền.

**Status:** done

- [ ] Test: có quyền Lịch trận thì thấy link tới `/thiet-lap`.
- [ ] Test: chỉ có quyền Xếp team, hoặc phiên chưa tải xong, thì thấy câu thông báo và không có link.
- [ ] Các test hiện có của màn xếp team vẫn xanh mà không phải sửa.

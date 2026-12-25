# Nhật ký quyết định: ui-readability

## 2026-12-25 - Test màn xếp team được thêm một dòng mock

- **Decided by:** user (chủ app): sau khi được đề xuất dòng mock, user yêu cầu làm nốt và mở PR
- **Decision:** `team-builder-screen.test.tsx` mock `CreateScheduleLink`.
- **Reason:** component mới gọi `useSession`, mà test nhánh trống không có `QueryClientProvider`.
- **Changes:** ticket 05, tiêu chí "Các test hiện có của màn xếp team vẫn xanh mà không phải sửa".

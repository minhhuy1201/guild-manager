# 12: Header gọn lại

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** Header vừa màn hình từ 640px: ba link Điểm danh, Chiến thuật, POV và menu "Quản lý" gồm các trang quản lý người dùng có quyền. Lịch sử điểm danh thành tab của trang Điểm danh. Thanh tab điện thoại có Điểm danh, POV, Quản lý, Tôi.

**Blocked by:** None (can start immediately)

**Model:** sonnet - UI restructure through `interface-design`, no migration

**Status:** code done, criterion 1 (no horizontal scroll 640-1440px) not measured: needs login + Playwright, neither available to the agent

- [ ] Không cuộn ngang ở 640, 768, 1024, 1280, 1440px; đo lại như cách đo trong spec (Playwright, `scrollWidth`)
- [x] Menu "Quản lý" chỉ có mục người dùng có quyền và ẩn hẳn khi không có mục nào; Đua mèo rời menu avatar
- [x] `/lich-su-diem-danh` giữ địa chỉ và hiện như tab "Lịch sử"
- [x] Thanh tab điện thoại bốn ô; "Quản lý" mở danh sách từ dưới lên chỉ với trang dùng được trên điện thoại
- [x] Test Vitest cho nav items, main nav, mobile tab bar, header menu cập nhật
- [x] Test, typecheck, lint xanh

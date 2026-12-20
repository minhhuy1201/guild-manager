# 14: Dropdown chọn bang và branding

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** ADMIN bấm logo để chọn Guild đang quản lý; mọi trang áp dụng cho Guild đó và lựa chọn còn sau khi tải lại. Người khác thấy tên Guild của mình. Tiêu đề trang theo Liên đoàn.

**Blocked by:** 01, 12

**Model:** sonnet - UI and session behaviour, no migration

**Status:** done

- [x] Dropdown ở logo chỉ với ADMIN, gồm hai Guild và link "Trang chủ"; người khác thấy tên Guild không có dropdown
- [x] Lựa chọn lưu trong cookie; `apiFetch` gửi `GUILD_HEADER`; đổi Guild tải lại trang
- [x] Đăng xuất tải lại trang để xoá cache
- [x] Tên Guild trên header lấy từ Guild đang chọn; hậu tố tiêu đề trang thành "Liên đoàn Mèo Mập"
- [x] Tab Thành viên có ô chọn bang cho ADMIN (API đã có từ ticket 01; decision 2026-12-20)
- [x] Test Vitest cho dropdown và header
- [x] Test, typecheck, lint xanh

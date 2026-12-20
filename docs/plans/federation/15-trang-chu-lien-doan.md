# 15: Trang chủ Liên đoàn

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** `/trang-chu` giới thiệu Liên đoàn Mèo Mập với giọng hard PVP Nghịch Thuỷ Hàn, hai khối ngắn cho hai Guild, trụ cột và các bước gia nhập, một nút đăng nhập. Không còn khối lãnh đạo.

**Blocked by:** 06

**Model:** sonnet - public page redesign through `interface-design`, no migration

**Status:** code done, copy awaiting owner approval

- [ ] Nội dung chữ được viết nháp và chủ app duyệt trước khi ticket xong (nháp có trong `features/landing/lib/guild-info.ts` và `landing-hero.tsx`, chờ duyệt)
- [x] Bỏ khối lãnh đạo, danh sách lãnh đạo hardcode và ảnh lãnh đạo không còn dùng
- [x] Metadata và OpenGraph theo Liên đoàn
- [ ] Kiểm bằng mắt ở desktop và mobile (chưa làm: dự án không có Playwright/trình duyệt, không được chạm server dev)
- [x] Test, typecheck, lint xanh

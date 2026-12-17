# 04: Cập nhật rule web và bảng "Where new behavior goes"

Spec: [`docs/specs/paged-list.md`](../../specs/paged-list.md). Decision log: [`docs/decisions/paged-list.md`](../../decisions/paged-list.md) (entry mới nhất thắng spec) và entry 2026-12-17 trong [`docs/decisions/pov.md`](../../decisions/pov.md). Sketch: [`architecture.md`](architecture.md) là hợp đồng; lệch sketch thì báo trong hand-back. Rule: `.claude/rules/web/*`, `.claude/rules/api/module.md`, `.claude/rules/shared.md`.

**What to build:** Người (hoặc agent) thêm một danh sách tăng mãi sau này đọc rule và tài liệu là biết dùng contract phân trang ở server, và biết state của danh sách đó nằm trên URL chứ không trong Zustand.

**Blocked by:** 01

**Model:** haiku - 2 file tài liệu, theo format bảng và gạch đầu dòng có sẵn, không logic

**Status:** done

- [ ] Rule `data-flow` của web thêm ngoại lệ: danh sách phân trang ở server giữ trang và bộ lọc trên URL qua hook danh sách phân trang dùng chung; filter khác vẫn ở Zustand.
- [ ] Bảng "Where new behavior goes" trong `docs/architecture.md` thêm một dòng "Một danh sách tăng mãi" chỉ tới schema phân trang dùng chung, phần chung phía API và hook web.
- [ ] Viết tiếng Anh, dùng dấu gạch `-`, không em dash.

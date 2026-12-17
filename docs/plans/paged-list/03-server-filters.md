# 03: Bộ lọc ở server cho ngày đánh và "POV của tôi"

Spec: [`docs/specs/paged-list.md`](../../specs/paged-list.md). Decision log: [`docs/decisions/paged-list.md`](../../decisions/paged-list.md) (entry mới nhất thắng spec) và entry 2026-12-17 trong [`docs/decisions/pov.md`](../../decisions/pov.md). Sketch: [`architecture.md`](architecture.md) là hợp đồng; lệch sketch thì báo trong hand-back. Rule: `.claude/rules/web/*`, `.claude/rules/api/module.md`, `.claude/rules/shared.md`.

**What to build:** Tab "Tất cả" có ô tìm theo đối thủ, chọn loại buổi (Tất cả / GW / Scrim), công tắc "Chỉ ngày có POV" và nút "Xoá bộ lọc". Tab "Của tôi" có chọn loại buổi và "Xoá bộ lọc". Lọc chạy ở server; bộ lọc nằm trên URL; đổi bộ lọc về trang 1. Khi không có kết quả, màn nói rõ là không ngày nào (hay POV nào) khớp bộ lọc, khác với câu "chưa có gì".

**Blocked by:** 02

**Model:** sonnet - thêm logic lọc trên contract sẵn có, không đổi shape

**Status:** done (real-app check at desktop and 390px still open)

- [ ] Shared: bộ lọc loại buổi (`all` | `gw` | `scrim`, mặc định `all`, type alias riêng); query ngày đánh thêm `q` (cắt khoảng trắng, độ dài tối đa là hằng có tên, mặc định rỗng), `kind`, `hasPov` (`stringbool`, mặc định false); query "của tôi" thêm `kind`.
- [ ] `/povs/days`: `q` khớp đối thủ (chứa chuỗi, không phân biệt hoa thường); `kind` lọc GW/Scrim; `hasPov` chỉ giữ ngày có POV chưa gỡ mà người gọi được xem (member không tính POV ẩn, Admin có), tính bằng danh sách id ngày có POV trong module POV rồi truyền `onlyIds` vào đọc theo trang của module lịch đánh. Module lịch đánh không biết POV tồn tại.
- [ ] `/povs/mine`: `kind` lọc qua quan hệ ngày đánh của POV.
- [ ] Test `PovService` cho từng bộ lọc, `hasPov` cho cả member và Admin; giá trị lọc sai trả 400.
- [ ] Web có hook debounce nhỏ (không thêm thư viện); ô tìm ghi URL sau 300ms kể từ phím cuối.
- [ ] Thanh lọc theo pattern có sẵn: ô tìm có `FilterClearButton`, select dùng `ClearableSelectTrigger`, "Xoá bộ lọc" cuối hàng luôn hiện, `disabled` khi không lọc gì, xoá mọi bộ lọc của tab trong một lần ghi URL. Không gì trên màn xê dịch khi nút X hiện.
- [ ] Hai câu rỗng cho mỗi tab: không lọc gì (câu hiện tại) và đang lọc ("Không ngày đánh nào khớp bộ lọc." / tương đương cho "Của tôi").
- [ ] Test màn: đổi từng bộ lọc gọi `replace` với URL gọn và trang 1; giá trị sai trên URL về mặc định; "Xoá bộ lọc" disabled/enabled đúng; hai câu rỗng.
- [ ] Kiểm tra trên app thật ở desktop và phone (390px): thanh lọc không tràn, không xê dịch. Ghi lại đã xem gì.
- [ ] `pnpm --filter api test`, `pnpm --filter web test`, typecheck và lint xanh.

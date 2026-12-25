# 03: Kênh phái theo bang trong tab "Bang hội"

Spec: [`docs/specs/discord-command-options.md`](../../specs/discord-command-options.md) · Decisions: `docs/decisions/discord-command-options.md` (chưa có cho tới quyết định đầu tiên sau khi duyệt)

**What to build:** Admin hoặc Đương Gia mở Thiết lập, tab "Bang hội", thấy khối "Kênh phái" có tám ô, mỗi lưu phái một ô chọn channel Discord. Lưu xong thì tải lại vẫn còn. Hai bang có hai bộ riêng. Khối này cùng dạng với khối "Role phái" và dùng chung thanh lưu, nhưng Đương Gia cũng thấy, còn "Role phái" vẫn chỉ Admin thấy.

Dữ liệu nằm trong một bảng mới, khoá `(bang, lưu phái)`. Cấu hình Discord của bang có thêm một mục đủ tám lưu phái, null là chưa chọn, lưu chung một transaction với role và bảy kênh hiện có.

**Blocked by:** None (can start immediately)

**Model:** opus - migration thêm bảng và đổi contract cấu hình Discord của bang

**Status:** done, trừ tiêu chí hiển thị theo bề rộng (chưa xem trên trình duyệt)

- [ ] Migration chỉ thêm bảng, không đổi dữ liệu cũ
- [ ] Integration test: lưu cho một bang không đổi bang kia; bỏ chọn một ô thì ô đó thành null; hai lưu phái dùng chung một channel được
- [ ] Lưu cấu hình thất bại thì role, bảy kênh và kênh phái đều giữ giá trị cũ
- [ ] Danh sách chọn có cả channel text, announcement, forum và media
- [ ] Component test: Đương Gia thấy "Kênh phái" và không thấy "Role phái"; Admin thấy cả hai; đổi một ô thì thanh lưu đếm một thay đổi; "Huỷ" trả lại giá trị đã lưu
- [ ] Khối hiển thị đúng ở bề rộng điện thoại, tablet và desktop, không làm trang tràn ngang
- [ ] `docs/architecture.md` mô tả bảng mới

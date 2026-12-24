# 02: Gỡ `/cau-hinh-kenh`

Spec: [`docs/specs/discord-command-options.md`](../../specs/discord-command-options.md) · Decisions: `docs/decisions/discord-command-options.md` (chưa có cho tới quyết định đầu tiên sau khi duyệt)

**What to build:** Bot không đăng ký và không trả lời `/cau-hinh-kenh` nữa; kênh chỉ chọn trên web. Ai còn thấy lệnh cũ trong Discord và gõ thì nhận câu chỉ tới Thiết lập, tab "Bang hội". Form cấp quyền trên web không còn ô của lệnh này. Quyền `CAU_HINH_KENH` biến mất khỏi enum dùng chung và khỏi database.

Migration phải gỡ giá trị này khỏi danh sách quyền của thành viên trước khi đổi kiểu enum, vì Prisma không sinh bước chuyển dữ liệu. Cột là một mảng enum có giá trị mặc định. Repo có tiền lệ gỡ giá trị enum: migration gỡ vai trò LEADER.

**Blocked by:** 01 (Bỏ option `bang` và báo lỗi tham số rõ ràng)

**Model:** opus - migration gỡ một giá trị enum khỏi dữ liệu quyền đang có

**Status:** done

- [ ] Lệnh, test của lệnh và phần ghi từng kênh chỉ lệnh này dùng đã xoá
- [ ] Gõ `/cau-hinh-kenh` nhận đúng câu trong spec, chỉ người gõ thấy
- [ ] Migration thử trên database local: thành viên giữ `CAU_HINH_KENH` cùng quyền khác thì chỉ mất `CAU_HINH_KENH`; người chỉ giữ quyền này còn danh sách rỗng; giá trị mặc định của cột còn nguyên
- [ ] Test đồng bộ enum giữa Prisma và package dùng chung xanh
- [ ] Form cấp quyền không còn ô `/cau-hinh-kenh`
- [ ] Câu báo thiếu kênh của nhắc điểm danh chỉ tới Thiết lập, không nhắc lệnh đã gỡ
- [ ] `docs/architecture.md`, `docs/development.md`, `docs/production.md` và comment trong code không còn hướng dẫn chạy lệnh này

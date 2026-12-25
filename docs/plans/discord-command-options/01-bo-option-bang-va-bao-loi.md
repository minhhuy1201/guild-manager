# 01: Bỏ option `bang` và báo lỗi tham số rõ ràng

Spec: [`docs/specs/discord-command-options.md`](../../specs/discord-command-options.md) · Decisions: `docs/decisions/discord-command-options.md` (chưa có cho tới quyết định đầu tiên sau khi duyệt)

**What to build:** Không lệnh nào còn option `bang`, kể cả `/khao-sat-luu-phai` đang tắt. Mọi lệnh chạy trong bang của người gõ, trừ hai lệnh có `nguoi`: Admin gõ `/diem-danh-ho` thì theo bang của người được điểm danh; Admin gõ `/chao-mung` thì theo hồ sơ của người mới, rồi role bang của họ, rồi bang của Admin. Role lấy từ dữ liệu thành viên Discord gửi kèm option `nguoi` (`data.resolved`); kiểm tra dạng dữ liệu này với tài liệu chính thức của Discord trước khi viết schema. Tham số không hợp lệ thì bot trả lời riêng người gõ, theo bảng "Báo lỗi tham số" của spec. Ticket này giữ nguyên option `luu-phai` (ticket 04) và lệnh `/cau-hinh-kenh`, chỉ bỏ `bang` của nó (ticket 02 gỡ lệnh).

**Blocked by:** None (can start immediately)

**Model:** sonnet - có luật chọn bang và nhiều nhánh báo lỗi mới

**Status:** done

- [ ] Một test duyệt mọi lệnh, gồm option nằm trong subcommand, và không thấy option `bang` nào
- [ ] Danh sách bang viết cứng và phần nhận bang được yêu cầu khi xác định người gõ đã xoá, cùng export và test chỉ dùng cho chúng
- [ ] `/diem-danh-ho`: Admin mở được bảng của người bang kia, bảng ghi đúng tên bang đó; người khác bị từ chối với câu mới trong spec
- [ ] `/chao-mung`, Admin: có test cho hồ sơ, đúng một role bang, không có role bang, có hai role bang; người không phải Admin luôn dùng bang của mình
- [ ] `/thong-bao` và `/nhac-diem-danh` chạy cho bang của người gõ
- [ ] Mỗi dòng của bảng báo lỗi có test: đúng câu, chỉ người gõ thấy, không đăng gì vào kênh. Trừ dòng `/cau-hinh-kenh` đã gỡ, thuộc ticket 02
- [ ] Lỗi tham số thiếu hoặc lạ vẫn ghi log chi tiết cho người vận hành
- [ ] `docs/architecture.md` và `docs/production.md` không còn hướng dẫn dùng `bang`

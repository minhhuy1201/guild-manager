# 02: Câu chữ cấu hình và tài liệu sống

Spec: [`docs/specs/attendance-reminder-channel.md`](../../specs/attendance-reminder-channel.md).
Decision log: `docs/decisions/attendance-reminder-channel.md` (chưa có file nghĩa là chưa có quyết định mới).

Đọc trước: spec ở trên và diff của ticket 01.

**What to build:** Admin chọn channel Bang chiến, ở Thiết lập / Bang hội hoặc bằng `/cau-hinh-kenh`,
đọc được rằng tin nhắc điểm danh cũng đăng ở đó. Tài liệu sống mô tả đúng cách nhắc mới.

**Blocked by:** 01 - Đăng Attendance reminder vào channel Bang chiến.

**Model:** sonnet - chạm hơn 2 file, qua cả web, API và docs.

**Status:** done

- [x] Thiết lập / Bang hội: mô tả channel Bang chiến nói bot đăng đội hình và nhắc điểm danh ở đó.
- [x] `/cau-hinh-kenh`: câu xác nhận của Bang chiến nói thêm việc nhắc điểm danh. Câu của Cảnh báo admin nói về lỗi và người không nhận được tin nhắn đội hình, không còn nói về tin nhắc điểm danh.
- [x] Test đang kiểm các câu trên cập nhật theo. Giá trị và nhãn của mục đích channel không đổi.
- [x] `GLOSSARY.md`: **Attendance reminder** là tin đăng trong channel Bang chiến của Guild, ping các nhân vật chưa trả lời cho những ngày đánh sắp hết hạn. Rà lại dòng _Avoid_ cho khớp nghĩa mới.
- [x] `docs/architecture.md`: sửa mọi đoạn nói lượt nhắc gửi DM: mô tả module `discord-bot`, dòng endpoint cron, bảng `BotChannel`, quy tắc giờ nhắc và `/nhac-diem-danh`, đoạn job theo lịch tự báo lỗi (nay báo khi lượt chạy lỗi hoặc chưa có channel).
- [x] `docs/production.md`: sửa mục cron nhắc điểm danh, mục bot của liên bang và dòng `DISCORD_BOT_TOKEN`. Nêu việc cần làm trước khi merge: mỗi Guild chọn channel Bang chiến và cấp quyền View Channel, Send Messages, Embed Links. Cron bị gọi hai lần thì ping hai lần.
- [x] `docs/development.md`: rà dòng `DISCORD_BOT_TOKEN`, sửa nếu sai với cách nhắc mới.
- [x] Không sửa spec, plan cũ hay `docs/archive/`. Docs sống viết tiếng Anh, dùng dấu `-`, không dùng em dash trong câu mới.

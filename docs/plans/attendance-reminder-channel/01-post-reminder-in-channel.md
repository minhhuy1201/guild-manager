# 01: Đăng Attendance reminder vào channel Bang chiến

Spec: [`docs/specs/attendance-reminder-channel.md`](../../specs/attendance-reminder-channel.md).
Decision log: `docs/decisions/attendance-reminder-channel.md` (chưa có file nghĩa là chưa có quyết định mới).

Đọc trước: spec ở trên; `.claude/rules/api/discord.md` và `.claude/rules/api/module.md`; trong module
`discord-bot`: service nhắc điểm danh, builder tin nhắc, câu cảnh báo admin, lệnh `/nhac-diem-danh`,
service channel của bot, hàm cắt theo giới hạn ký tự, và cách service đăng đội hình xử lý lỗi 403.
Bản đăng channel trước đây (builder, service, test) nằm ở cha của commit `f45582cc`: xem bằng
`git show f45582cc^:<đường dẫn>`. Dùng làm mẫu, không chép nguyên: bản đó cắt bớt danh sách ping, chưa
có nhiều Guild, và dùng một mục đích channel đã bị xoá.

**What to build:** Mỗi sáng 9h và khi có người gõ `/nhac-diem-danh`, bot đăng Attendance reminder vào
channel Bang chiến của Guild, ping mọi người chưa trả lời và liệt kê ai thiếu ngày nào. Không còn DM
nhắc điểm danh. Khi không đăng được, admin biết lý do.

**Blocked by:** None (can start immediately).

**Model:** sonnet - đổi logic gửi và kiểu kết quả của lượt nhắc.

**Status:** done

Nội dung tin:

- [ ] Tin đầu có câu dẫn, ping trong `content`, một embed và hàng nút `buildEntryButtons`.
- [ ] Mỗi ngày đánh là một block: icon 🛡️/⚔️ và tên ngày, hạn chót (`formatDeadlineLabel`) kèm số người còn thiếu, tên người đã liên kết, dòng "Chưa liên kết Discord" khi có.
- [ ] Người thiếu nhiều ngày chỉ được ping một lần trong cả lượt.
- [ ] Ping không vừa 2000 ký tự thì sang tin kế tiếp, chỉ gồm ping. Test với số người đủ lớn chứng minh: mỗi người được ping đúng một lần, mọi tin nằm trong giới hạn, không ping nào bị cắt đôi.
- [ ] `allowed_mentions` của mỗi tin chỉ liệt kê đúng những người có trong tin đó.
- [ ] Tên trong embed vẫn cắt theo giới hạn của embed, kèm "và N người nữa".
- [ ] Chỉ có người chưa liên kết Discord thì vẫn đăng tin, không có ping.

Lượt nhắc:

- [ ] Đăng vào channel `BANG_CHIEN` của đúng Guild. Lượt nhắc không còn dùng `DmSenderService`; service này vẫn còn cho Team notice.
- [ ] Cách tìm ngày đến hạn và người thiếu không đổi. Cron và lệnh vẫn gọi chung một hàm `run`.
- [ ] Kết quả là một trong ba dạng: `nothing-due`; `no-channel`; `sent`, mang số ngày đánh, số người cần nhắc (mỗi nhân vật đếm một lần) và tên người chưa liên kết Discord.
- [ ] Chỉ xét channel sau khi biết có người cần nhắc: Guild chưa chọn channel mà không có ai cần nhắc thì trả `nothing-due`, không cảnh báo.
- [ ] Discord từ chối bất kỳ tin nào thì lượt chạy ném lỗi, không tự gửi lại.

Lượt cron:

- [ ] `no-channel`: đăng cảnh báo vào `ADMIN_ALERT` của Guild đó, chỉ admin tới Thiết lập / Bang hội hoặc `/cau-hinh-kenh`. Lượt cron không tính là lỗi.
- [ ] Lỗi 403: cảnh báo có câu riêng, nêu quyền View Channel, Send Messages, Embed Links. Lỗi khác giữ câu lỗi hệ thống hiện có.
- [ ] Một Guild lỗi không chặn Guild sau; lỗi đầu tiên vẫn được ném lại sau khi chạy hết.
- [ ] `sent` thì không đăng gì vào `ADMIN_ALERT`, kể cả khi có người chưa liên kết Discord.
- [ ] Việc dọn nhật ký quá hạn trong lượt cron giữ nguyên.

Lệnh `/nhac-diem-danh`:

- [ ] Vẫn trả lời trễ, chỉ người gõ thấy. Định nghĩa lệnh và option không đổi.
- [ ] `sent`: báo số người, số ngày đánh, và tên người chưa liên kết Discord khi có (cắt theo giới hạn ký tự).
- [ ] `no-channel` và lỗi 403 đều có câu riêng nói cách sửa. Lỗi khác vẫn đi theo đường lỗi chung của router. Câu `nothing-due` giữ nguyên.

Dọn dẹp và test:

- [ ] Xoá code chỉ phục vụ DM nhắc. Giữ phần liệt kê người không nhận được mà Team notice đang dùng; hành vi Team notice không đổi.
- [ ] Cập nhật comment còn nói lượt nhắc gửi DM trong các file đã chạm.
- [ ] Spec của builder, service nhắc, câu cảnh báo và lệnh cập nhật theo hành vi mới. Spec của Team notice và service gửi DM xanh mà không sửa kỳ vọng.
- [ ] Integration test hai Guild chứng minh mỗi Guild nhận tin về ngày đánh của mình, ở channel của mình, và không ping người của Guild kia.

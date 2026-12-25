# Nhắc điểm danh trong channel Bang chiến (Attendance reminder channel)

Status: approved

Decisions after approval: docs/decisions/attendance-reminder-channel.md

Thay cách gửi của spec [`attendance-reminder-dm.md`](attendance-reminder-dm.md) (xem
[decision log](../decisions/attendance-reminder-dm.md)). Thuật ngữ theo [`GLOSSARY.md`](../../GLOSSARY.md);
nghĩa của **Attendance reminder** đổi theo spec này: tin đăng trong channel Bang chiến của một Guild,
ping những ai chưa trả lời điểm danh cho các ngày đánh sắp hết hạn.

## Problem Statement

Cron 9h sáng và `/nhac-diem-danh` đang nhắn riêng từng người chưa điểm danh. Không ai khác trong bang
thấy ai còn thiếu. Admin muốn nhắc công khai: bot ping những người đó trong channel "Bang chiến" đã
chọn ở Thiết lập / Bang hội, để cả bang cùng thấy.

## Solution

Mỗi lượt nhắc đăng Attendance reminder vào channel Bang chiến của từng Guild. Tin ping mỗi người
chưa trả lời đúng một lần, liệt kê từng ngày đánh kèm hạn chót, số người và tên người còn thiếu, và
giữ hàng nút quen thuộc. Người chưa liên kết Discord ID không ping được, nên tin ghi tên họ riêng.
Bot không còn gửi DM nhắc điểm danh.

Danh sách ping vượt giới hạn một tin thì tách thành nhiều tin, để không ai bị cắt khỏi lượt ping.
Guild chưa chọn channel Bang chiến, hoặc bot không đăng được, thì bot báo vào channel Cảnh báo admin.
Bot không quay về gửi DM.

## Flows

### Một lượt nhắc đi những bước nào?

```mermaid
flowchart TD
    cron["Cron 9h, từng Guild (phạm vi Hôm nay)"] --> run["Tìm ngày đến hạn và người chưa trả lời"]
    cmd["/nhac-diem-danh (Hôm nay | Cả tuần)"] -->|"đủ quyền"| run
    run --> due{"Có ai cần nhắc?"}
    due -->|"không"| quiet["Không đăng gì"]
    due -->|"có"| channel{"Guild đã chọn channel Bang chiến?"}:::new
    channel -->|"có"| post["Đăng 1 tin, thêm tin nếu còn người chưa được ping"]:::new
    channel -->|"chưa"| missing["Kết quả: chưa có channel"]:::new
    post -->|"Discord nhận"| sent["Kết quả: đã nhắc"]
    post -->|"Discord từ chối"| failed["Lượt chạy lỗi"]
    missing -->|"lượt cron"| admin["Tin vào channel Cảnh báo admin"]
    failed -->|"lượt cron"| admin
    sent -->|"lượt chạy tay"| reply["Trả kết quả riêng cho người gõ lệnh"]
    missing -->|"lượt chạy tay"| reply
    failed -->|"lượt chạy tay"| reply
    quiet -->|"lượt chạy tay"| reply
    classDef new stroke-width:3px,stroke-dasharray:4 2
```

## User Stories

1. Là thành viên chưa điểm danh, tôi muốn được ping trong channel Bang chiến, để biết mình còn thiếu.
2. Là thành viên thiếu nhiều ngày, tôi muốn chỉ bị ping một lần mỗi lượt nhắc, để không bị dồn thông báo.
3. Là thành viên trong bang, tôi muốn thấy ai chưa điểm danh cho ngày nào, để nhắc nhau.
4. Là thành viên, tôi muốn thấy hạn chót của từng ngày đánh, để trả lời kịp.
5. Là thành viên, tôi muốn bấm Điểm danh ngay, Xin nghỉ, Tự động điểm danh hoặc Mở website ngay dưới tin.
6. Là thành viên đã trả lời, kể cả trả lời "Không", tôi muốn không bị ping.
7. Là thành viên đang xin nghỉ hoặc bật tự động điểm danh, tôi muốn không bị ping cho ngày đã được tính.
8. Là thành viên, tôi muốn không còn nhận DM nhắc điểm danh.
9. Là thành viên của một Guild, tôi muốn chỉ thấy tin nhắc của Guild mình trong channel Guild mình chọn.
10. Là admin, tôi muốn dùng channel Bang chiến đã chọn, để không phải cấu hình thêm channel nào.
11. Là admin, tôi muốn thấy tên người chưa liên kết Discord ngay trong tin, để tự nhắc và liên kết cho họ.
12. Là admin của bang đông, tôi muốn mọi người thiếu đều được ping, kể cả khi phải tách nhiều tin.
13. Là admin, tôi muốn không có tin nào khi không ai cần nhắc.
14. Là admin, tôi muốn cron báo vào channel Cảnh báo admin khi chưa chọn channel Bang chiến mà có người cần nhắc.
15. Là admin, tôi muốn cảnh báo nói rõ khi bot thiếu quyền đăng, để biết cần sửa gì trong Discord.
16. Là admin, tôi muốn một Guild bị lỗi không chặn lượt nhắc của Guild khác.
17. Là người gõ `/nhac-diem-danh`, tôi muốn lệnh đăng vào cùng channel và dùng cùng quy tắc với cron.
18. Là người gõ `/nhac-diem-danh`, tôi muốn thấy riêng kết quả: đã nhắc bao nhiêu người, bao nhiêu ngày, ai chưa liên kết Discord, hoặc vì sao không đăng được.
19. Là admin, tôi muốn mô tả channel Bang chiến ở Thiết lập nói rõ tin nhắc cũng đăng ở đó.
20. Là admin, tôi muốn DM đội hình (Team notice) hoạt động y như cũ.

## Implementation Decisions

- **Không đổi:** giờ cron, quy tắc ngày nhắc, hai phạm vi `today` và `week`, cách xác định ai thiếu,
  quyền dùng `/nhac-diem-danh`, kiểu trả lời trễ của lệnh. Cron và lệnh vẫn gọi chung một hàm chạy.
- **Channel đích** là mục đích `BANG_CHIEN` có sẵn. Không thêm mục đích channel, không đổi schema,
  không migration, không thêm biến môi trường.
- **Tin đầu tiên** gồm câu dẫn, các ping, một embed và hàng nút. Embed có một block mỗi ngày đánh:
  icon và tên ngày, hạn chót kèm số người còn thiếu, tên người đã liên kết, rồi dòng "Chưa liên kết
  Discord" nếu có. Ping nằm trong phần nội dung tin, không nằm trong embed, vì ping trong embed không
  gửi thông báo.
- **Tách tin:** ping không vừa giới hạn 2000 ký tự của tin đầu thì sang tin kế tiếp. Tin kế tiếp chỉ
  có ping, không lặp embed và nút. Không cắt giữa một ping. Mỗi tin chỉ cho phép ping đúng những
  người có trong tin đó, không bao giờ cho phép `@everyone` hay role.
- **Tên trong embed** vẫn cắt theo giới hạn ký tự của embed và ghi "và N người nữa". Việc cắt tên
  không ảnh hưởng ai được ping.
- **Chỉ có người chưa liên kết Discord:** vẫn đăng tin, không có ping.
- **Kết quả một lượt nhắc** có ba dạng: `nothing-due`; `no-channel`; và `sent`, mang số ngày đánh, số
  người cần nhắc và tên người chưa liên kết Discord. Bỏ hai nhóm "chặn DM" và "chưa gửi được" khỏi
  kết quả nhắc. Team notice vẫn dùng hai nhóm đó.
- **Chưa chọn channel:** chỉ xét sau khi biết có người cần nhắc, nên Guild không có gì để nhắc không
  bị cảnh báo mỗi sáng. Cron đăng cảnh báo vào `ADMIN_ALERT` và không tính là lượt chạy lỗi.
- **Discord từ chối tin:** lượt chạy ném lỗi. Cron báo `ADMIN_ALERT`, chạy tiếp Guild khác, rồi ném lại
  lỗi đầu tiên để Vercel ghi thất bại. Lỗi 403 có câu riêng, nêu quyền cần bật; lỗi khác dùng câu lỗi
  hệ thống hiện có. `/nhac-diem-danh` cũng trả câu riêng cho 403.
- **Lỗi giữa chừng khi tách nhiều tin:** coi cả lượt là lỗi, không tự gửi lại. Chạy lại lệnh sẽ ping lại
  cả những người đã được ping ở tin trước.
- **Người chưa liên kết Discord** không còn kích hoạt cảnh báo admin, vì tin nhắc đã ghi tên họ.
- **Câu chữ cấu hình:** mô tả của channel Bang chiến ở Thiết lập và câu xác nhận của `/cau-hinh-kenh`
  nói thêm việc nhắc điểm danh. Câu của Cảnh báo admin thôi nói về người không nhận được DM nhắc.
- **Tài liệu sống** cập nhật cùng PR: `GLOSSARY.md`, `docs/architecture.md`, `docs/production.md`.

## Testing Decisions

Test kiểm hành vi nhìn từ ngoài: tin nào vào channel nào, ai được ping, kết quả trả về, admin thấy
gì. Fake ở biên Discord. Mọi seam đều có spec sẵn:

1. **Service nhắc điểm danh** (seam chính): đăng đúng channel của từng Guild, không gửi DM, ba dạng kết
   quả, cảnh báo admin, một Guild lỗi không chặn Guild khác.
2. **Builder tin nhắc:** ping mỗi người một lần, tách tin không mất người nào, giới hạn ký tự, người
   chưa liên kết Discord. Prior art: spec của builder trước khi chuyển sang DM, còn trong lịch sử git.
3. **`/nhac-diem-danh`:** câu trả lời cho từng dạng kết quả và cho lỗi 403.
4. **Integration test của bot với hai Guild:** mỗi Guild nhận tin về ngày đánh của mình ở channel mình.

Spec của Team notice và của service gửi DM phải xanh mà không sửa kỳ vọng.

## Out of Scope

- Cho mỗi Guild chọn giữa DM và channel, hoặc gửi cả hai.
- Channel nhắc riêng. User chọn dùng channel Bang chiến (2026-12-23).
- Đổi giờ cron, quy tắc ngày nhắc, hoặc nhắc nhiều đợt trong ngày.
- Chống gửi trùng khi Vercel gọi cron hai lần, như hiện tại.
- Tự gửi lại khi Discord từ chối.

## Further Notes

- Đánh đổi đã biết: spec trước chuyển sang DM vì ping hàng loạt gây ồn và dễ khiến channel bị mute.
  Channel Bang chiến còn đăng đội hình, nên người mute sẽ lỡ cả tin đó.
- Trước khi deploy, mỗi Guild cần chọn channel Bang chiến và cho bot quyền View Channel, Send Messages,
  Embed Links ở đó. Cấu hình trên production: chưa kiểm tra.

## Sources

- Code đọc ngày 2026-12-23 tại `ce544324`: `ReminderService`, `buildReminder`, `reminder-alert`,
  `BotChannelService`, `AdminAlertService`, `FormationAnnouncerService`, `takeWithinLimit`.
- Bản đăng channel trước đây: cha của commit `f45582cc`.
- [`docs/specs/attendance-reminder-dm.md`](attendance-reminder-dm.md).

# Nhất Tuyến Khiên

Status: approved (2026-12-25)

Decisions after approval: docs/decisions/bond.md

Ngày: 2026-12-25.

Thuật ngữ theo [`GLOSSARY.md`](../../GLOSSARY.md). Khái niệm mới: **Bond** (UI: "Nhất Tuyến Khiên").

## Problem Statement

Trong game, hai nhân vật đã kết bạn và đạt 3000 điểm thân mật được tăng chỉ số khi đứng chung một đội 6
người. Người xếp đội hình không biết ai có Bond với ai, vì thông tin này chỉ nằm trong game. Họ phải hỏi
từng người, hoặc bỏ lỡ phần chỉ số đó.

## Solution

Mỗi thành viên tự khai mình có Bond với ai, bằng nút "Khai Nhất Tuyến Khiên" dưới tin điểm danh trên
Discord hoặc trên trang điểm danh của web. Một người khai thì cả hai được nối. Họ sửa lại lúc nào cũng được.

Trên màn xếp đội hình, thẻ của người có Bond mang một icon. Rê chuột vào thẻ, hoặc kéo thẻ, thì có dây nối
tới từng người kia, nên người xếp biết nên đặt ai vào cùng đội.

## Flows

### Một Bond được khai và tới màn xếp đội hình thế nào?

```mermaid
flowchart LR
  discord["Tin lịch tuần, tin nhắc<br/>điểm danh trên Discord"] -->|"bấm Khai Nhất Tuyến Khiên"| panel["Bảng riêng của người bấm"]:::new
  web["Trang điểm danh"] -->|"bấm Khai Nhất Tuyến Khiên"| dialog["Hộp thoại khai"]:::new
  panel -->|"thêm hoặc gỡ một người"| rule{"Người kia là thành viên khác,<br/>cùng Guild?"}:::new
  dialog -->|"thêm hoặc gỡ một người"| rule
  rule -->|"không"| refuse["Báo lý do, không lưu người đó"]:::new
  rule -->|"có"| store["Danh sách Bond,<br/>một dòng cho mỗi cặp"]:::new
  store -->|"các cặp cùng Guild"| builder["Màn xếp đội hình:<br/>icon, dây nối, tooltip"]
  classDef new stroke-width:3px,stroke-dasharray:4 2
```

## User Stories

1. Là thành viên, tôi muốn khai Bond ngay dưới tin điểm danh trên Discord, để không phải mở web.
2. Là thành viên, tôi muốn khai Bond trên trang điểm danh, cạnh "Xin nghỉ phép" và "Tự động điểm danh", để làm luôn khi đang ở đó.
3. Là thành viên, tôi muốn khai nhiều người, để thể hiện đủ các Bond của mình.
4. Là thành viên, tôi muốn người kia tự được nối khi tôi khai, để họ không phải khai lại.
5. Là thành viên, tôi muốn thấy danh sách Bond hiện có của mình, kể cả cái người khác khai, để biết còn thiếu ai.
6. Là thành viên, tôi muốn thêm hoặc gỡ lúc nào cũng được, để danh sách luôn đúng với game.
7. Là thành viên, tôi muốn gỡ được một Bond do người kia khai nhầm, để không bị xếp đội sai.
8. Là thành viên, tôi muốn chọn trên web một người chưa gắn Discord ID, để Bond đó vẫn được ghi nhận.
9. Là thành viên, tôi muốn được báo rõ tên và lý do khi một người tôi chọn không khai được, để biết phải làm gì.
10. Là thành viên, tôi muốn những người hợp lệ vẫn được lưu khi trong lần chọn có người không hợp lệ, để không phải chọn lại.
11. Là thành viên, tôi muốn bảng khai trên Discord chỉ mình tôi thấy, để không làm đầy kênh.
12. Là người xếp đội hình, tôi muốn thấy ngay thẻ nào có Bond, để không phải rê chuột từng người.
13. Là người xếp đội hình, tôi muốn rê chuột vào một thẻ và thấy dây nối tới những người có Bond, để biết nên đặt ai vào cùng đội.
14. Là người xếp đội hình, tôi muốn thấy dây nối cả khi đang kéo thẻ, để thả đúng đội.
15. Là người xếp đội hình, tôi muốn dây nối tới cả người còn trong danh sách chưa xếp, để kéo họ vào.
16. Là người xếp đội hình, tôi muốn tooltip ghi tên từng người và họ đang ở đâu, để tìm được họ khi thẻ nằm ngoài màn hình.
17. Là người xếp đội hình, tôi muốn icon đổi trạng thái khi hai người đã chung đội, để biết Bond nào đang có tác dụng.
18. Là người xếp đội hình, tôi muốn có đủ các dấu hiệu này trong chế độ Toàn màn hình, để xếp ở đâu cũng như nhau.
19. Là người xếp đội hình, tôi muốn tắt dây nối khi thấy rối, để tập trung vào việc xếp.
20. Là người xếp đội hình, tôi muốn tắt mọi dấu hiệu của Bond, để nhìn đội hình gọn như trước.
21. Là người xếp đội hình, tôi muốn các dấu hiệu vẫn còn sau khi gửi Discord, để xếp lại khi có người báo nghỉ.
22. Là người nhận ảnh đội hình trên Discord, tôi muốn ảnh giữ nguyên như hiện nay, để dễ đọc.

## Implementation Decisions

### Bond là gì

- Một Bond chỉ có hoặc không. App không lưu điểm thân mật; mốc 3000 là luật của game, người khai tự biết.
- Bond không có chiều: A với B và B với A là một. Ai khai không ảnh hưởng tới quyền gỡ.
- Một nhân vật có thể có nhiều Bond. App không đặt giới hạn số lượng.
- Không cần người kia xác nhận. Một trong hai bên gỡ là Bond mất với cả hai.

### Phạm vi một Guild

- Chỉ khai được với thành viên cùng Guild. Bond khác Guild để làm sau.
- Khi một người chuyển Guild, Bond cũ không bị xóa nhưng không hiện ở đâu, vì mọi chỗ đọc đều chỉ lấy cặp
  đang cùng Guild. Nếu hai người lại cùng Guild thì Bond hiện lại.
- Xóa một thành viên thì xóa các Bond của họ.
- Guest không có Bond.

### Dữ liệu

- Một bảng mới, mỗi cặp một dòng gồm hai id nhân vật và lúc tạo. Hai id luôn được sắp theo một thứ tự cố
  định, khóa chính là cả hai cột, và một `CHECK` trong migration giữ thứ tự đó. Nhờ vậy hai người khai nhau
  cùng lúc vẫn chỉ ra một dòng, và không ai có Bond với chính mình.
- Migration bật Row Level Security cho bảng, theo quy ước hiện có.

### API

- Một module mới sở hữu bảng này. Các module khác gọi service của nó.
- Thành viên làm ba việc trên Bond của chính mình: đọc danh sách, thêm một người, gỡ một người. Thêm người đã
  có, hoặc gỡ người không có, là thành công và không đổi gì.
- **Thêm và gỡ là hai thao tác riêng, không có thao tác "ghi đè cả danh sách".** Người kia có thể vừa khai
  trong lúc bảng của mình đang mở; ghi đè từ một bảng cũ sẽ xóa mất Bond đó.
- Thao tác thêm từ chối chính mình và người không thuộc Guild của mình.
- Người có Capability `TEAM_BUILDER` đọc được mọi Bond của Guild đang mở.
- Khai cho chính mình không ghi nhật ký, giống "Tự động điểm danh".
- Schema của request và response nằm trong `packages/shared`.

### Discord

- Nút "💞 Khai Nhất Tuyến Khiên" là nút thứ năm trong hàng nút chung của tin lịch tuần và tin nhắc điểm danh.
  Discord cho tối đa 5 nút một hàng [1], nên hàng này đã đầy.
- Nút nằm trên tin công khai nên mở một tin riêng chỉ người bấm thấy. Tin đó gồm danh sách Bond hiện có và hai ô chọn:
  - **Thêm người:** ô chọn thành viên của server, luôn trống khi mở, chọn tối đa 25 người một lần [2].
  - **Gỡ người:** ô chọn từ danh sách Bond hiện có, gồm cả người chưa gắn Discord ID. Ẩn khi chưa có Bond nào.
- Chọn xong là lưu ngay, và bảng được viết lại theo trạng thái mới.
- Người không khai được (chính mình, bot, chưa có trong app, khác Guild) được liệt kê kèm lý do. Những người
  còn lại vẫn được lưu.
- Ô "Gỡ người" chứa tối đa 25 mục [3]. Ai có nhiều hơn thì bảng chỉ họ sang web để gỡ phần còn lại.
- Tin đã đăng trước khi có tính năng này không có nút mới.

### Trang điểm danh

- Nút "Khai Nhất Tuyến Khiên" đứng cùng hàng với "Xin nghỉ phép" và "Tự động điểm danh", và ẩn hiện cùng hai
  nút đó: không hiện khi đang xem Guild khác, vì thao tác tác động lên nhân vật của người xem.
- Nút mở một hộp thoại gồm ô tìm và chọn thành viên cùng Guild, danh sách Bond hiện có, và nút gỡ cho từng người.
- Ô chọn không liệt kê chính mình và những người đã có Bond.
- Mỗi lần thêm hoặc gỡ được lưu ngay.
- Mỗi người chỉ sửa Bond của mình. Quản lý không khai hộ được.

### Màn xếp đội hình

Chỉ thiết kế cho máy tính có chuột. Chủ app xác nhận không ai xếp đội hình trên điện thoại.

- **Icon:** thẻ của thành viên có ít nhất một Bond luôn mang icon. Icon sáng khi có ít nhất một người kia ở
  cùng đội trong trận đang mở.
- **Dây nối:** rê chuột vào thẻ, hoặc kéo thẻ, thì vẽ dây tới thẻ của từng người kia và làm nổi các thẻ đó, ở cả
  lưới lẫn danh sách chưa xếp. Khi kéo, dây đi theo thẻ. Dây không nhận chuột, nên không cản kéo thả.
- **Không vẽ dây** tới thẻ không có trên màn hình: bị cuộn khuất, bị bộ lọc ẩn, hoặc nằm trong hàng đội đang gập.
- **Tooltip:** dưới tên thành viên, ghi từng người có Bond và vị trí của họ trong trận đang mở: tên đội, "chưa
  xếp", hoặc "không tham gia ngày này".
- Mọi thứ tính theo đội hình đang hiện trên màn hình, kể cả bản nháp chưa lưu.
- **Chỉ hiện khi còn xếp được.** Ngày chưa đánh thì hiện, kể cả khi đã gửi Discord, vì có người báo nghỉ là phải
  xếp lại. Ngày đã đánh thì không còn icon, dây nối, thẻ sáng hay dòng Bond trong tooltip.
- **Trong một đội**, thẻ của những người có Bond đang có tác dụng sáng viền ngọc, và một sợi dây chạy dọc mép trái
  đội nối họ với nhau, có nút thắt ở từng người. Dây này luôn hiện, không cần rê chuột. Mỗi nhóm nối với nhau có
  một làn dây riêng, nút thắt mỗi làn một kiểu; 6 ô có nhiều nhất ba nhóm. Rê chuột vào một người thì dây của
  nhóm đó đậm lên, dây các nhóm khác mờ đi.
- **Hai nút**, đứng cạnh các tab trận, có ở cả màn hình thường lẫn Toàn màn hình, mặc định đều chưa bấm:
  - "Ẩn Nhất Tuyến Khiên" tắt mọi dấu hiệu của Bond.
  - "Ẩn dây nối" chỉ tắt dây khi rê chuột và khi kéo; icon, thẻ sáng, dây trong đội và tooltip vẫn còn. Nút này
    không hiện khi mọi dấu hiệu đã tắt.
- Lựa chọn của hai nút giữ nguyên khi đổi ngày, đổi trận hoặc vào Toàn màn hình, và trở về mặc định khi tải lại trang.
- Nếu không tải được Bond thì vẫn xếp đội hình được, chỉ thiếu các dấu hiệu này, và màn hình có báo lỗi.
- Ảnh đội hình gửi lên Discord không có dấu hiệu nào của Bond.

## Testing Decisions

- Test tốt chỉ kiểm hành vi nhìn từ ngoài: ai được nối với ai, người dùng thấy gì. Không kiểm thứ tự gọi hàm nội bộ.
- Bốn điểm test, đều theo mẫu có sẵn:
  1. **Service của module Bond**, Prisma giả. Ca bắt buộc: A khai thì B thấy, khai trùng, khai ngược chiều, gỡ từ
     phía không khai, chính mình, khác Guild, một người chuyển Guild rồi quay lại. Mẫu: test của Auto-attend.
  2. **Bộ định tuyến tương tác Discord**: mở bảng, thêm, gỡ, lựa chọn có cả người hợp lệ lẫn không hợp lệ, hơn 25
     Bond, người bấm chưa gắn nhân vật. Mẫu: test hiện có của bộ định tuyến và của hàng nút.
  3. **Hàng nút và hộp thoại trên trang điểm danh.** Mẫu: test của hàng nút nghỉ phép và hộp thoại nghỉ phép.
  4. **Màn xếp đội hình**: icon, trạng thái sáng, dây trong đội (hai nhóm, nhóm ba người), tooltip,
     thẻ được làm nổi khi rê chuột, hai nút ẩn, ngày đã đánh, ảnh gửi Discord không đổi.
     Mẫu: test của màn xếp đội hình và của ảnh đội hình.
- Test tự động không đo được đường vẽ của dây, vì môi trường test không có layout thật. Phần này kiểm tay trên
  trình duyệt: lưới thường, Toàn màn hình, đang cuộn, đang kéo.

## Out of Scope

- Bond giữa hai Guild: chủ app chọn làm sau (2026-12-25).
- Lưu điểm thân mật: chủ app xác nhận chỉ cần có hoặc không (2026-12-25).
- Màn xếp đội hình trên điện thoại: chủ app xác nhận không dùng (2026-12-25).
- Quản lý khai hộ, tự gợi ý hoặc tự xếp đội theo Bond, dấu hiệu Bond trong ảnh đội hình, Bond của Guest: đề
  xuất để ngoài bản đầu, chủ app không phản đối.
- Lệnh gõ tay trên Discord: nút dưới tin điểm danh đã đủ.

## Further Notes

- Tin nhắc điểm danh chỉ đăng khi có người chưa điểm danh. Tuần nào không có tin nhắc thì nút vẫn nằm dưới
  tin lịch tuần và trên web.

## Sources

Đọc ngày 2026-12-25, tại https://docs.discord.com/developers/components/reference.

1. Action Row: "Up to 5 contextually grouped buttons".
2. User Select, `max_values`: "Maximum number of items that can be chosen (defaults to 1); max 25".
3. String Select, `options`: "Specified choices in a select menu; max 25".

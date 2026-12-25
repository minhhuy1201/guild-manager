# Khai hộ Nhất Tuyến Khiên

Status: approved (2026-12-25)

Decisions after approval: docs/decisions/bond.md (dùng chung với [`bond.md`](bond.md))

Ngày: 2026-12-25.

Thuật ngữ theo [`GLOSSARY.md`](../../GLOSSARY.md). Spec này bổ sung cho [`bond.md`](bond.md): mọi luật của Bond ở
đó giữ nguyên, trừ câu "Quản lý không khai hộ được".

## Problem Statement

Màn xếp đội hình chỉ báo được Bond đã khai. Hiện mỗi người chỉ khai được cho chính mình. Ai không tự khai, hoặc
chưa gắn Discord ID nên không đăng nhập được, thì phải chờ người kia khai. Người quản lý biết hai người đó có
Bond cũng không ghi vào app được.

## Solution

Trong bảng Quản lý thành viên, mỗi hàng người xem được sửa có thêm nút "Nhất Tuyến Khiên". Nút mở một hộp thoại
riêng của thành viên đó: thêm người, gỡ người, rồi bấm **Lưu**. Trang Nhật ký ghi lại ai đã khai hộ cho ai.

## Flows

### Một lần khai hộ đi từ nút bấm tới danh sách Bond thế nào?

```mermaid
flowchart TD
  row["Hàng thành viên<br/>trong Quản lý thành viên"] --> canEdit{"Người xem được<br/>sửa hàng này?"}
  canEdit -->|"không"| lock["Dấu khóa, không có nút"]
  canEdit -->|"có, bấm nút Nhất Tuyến Khiên"| dialog["Hộp thoại Bond<br/>của thành viên đó"]:::new
  dialog -->|"thêm, gỡ, hoàn tác:<br/>chưa ghi gì"| dialog
  dialog -->|"đóng khi chưa Lưu"| drop["Bỏ mọi thay đổi"]:::new
  dialog -->|"bấm Lưu"| check{"Còn quyền, và người được thêm<br/>là thành viên khác cùng Guild?"}:::new
  check -->|"không"| refuse["Báo lỗi trong hộp thoại,<br/>không lưu gì"]:::new
  check -->|"có: người thêm, người gỡ"| store["Danh sách Bond"]
  check -->|"có, và không phải<br/>hàng của chính mình"| log["Nhật ký"]
  store -->|"các cặp cùng Guild"| builder["Màn xếp đội hình"]
  classDef new stroke-width:3px,stroke-dasharray:4 2
```

## User Stories

1. Là Admin, tôi muốn khai hộ Bond cho bất kỳ thành viên nào của Guild đang mở, để màn xếp đội hình đủ dữ liệu.
2. Là Đương Gia, tôi muốn khai hộ cho người trong Guild của mình, để không phải nhắc từng người.
3. Là Quản lý có quyền "Thành viên", tôi muốn khai hộ cho Bang chúng, để làm việc này thay Đương Gia.
4. Là người quản lý, tôi muốn mở Bond của một người ngay từ hàng của họ, để khai cho nhiều người liên tiếp.
5. Là người quản lý, tôi muốn thấy các Bond hiện có của người đó, kể cả Bond do người khác khai, để biết còn thiếu ai.
6. Là người quản lý, tôi muốn tìm người theo tên khi thêm, để không phải cuộn cả danh sách.
7. Là người quản lý, tôi muốn khai hộ cho người chưa gắn Discord ID, vì họ không tự khai được.
8. Là người quản lý, tôi muốn thêm và gỡ nhiều người rồi lưu một lần, để kiểm lại trước khi ghi.
9. Là người quản lý, tôi muốn thấy rõ ai "sẽ thêm", ai "sẽ gỡ", để không lưu nhầm.
10. Là người quản lý, tôi muốn hoàn tác từng dòng trước khi lưu, để sửa một lần bấm nhầm.
11. Là người quản lý, tôi muốn đóng hộp thoại mà không lưu, để bỏ hết thay đổi.
12. Là người quản lý, tôi muốn giữ nguyên các lựa chọn khi lưu lỗi, để không phải chọn lại.
13. Là người quản lý, tôi không muốn thấy nút ở hàng tôi không được sửa, để không bấm rồi mới bị từ chối.
14. Là thành viên, tôi muốn thấy và gỡ được Bond do quản lý khai hộ, để danh sách của tôi luôn đúng với game.
15. Là thành viên, tôi muốn Bond mình vừa khai không bị mất khi quản lý lưu một hộp thoại mở từ trước đó.
16. Là Admin, tôi muốn Nhật ký ghi ai khai hộ, cho ai, danh sách trước và sau theo tên, để tra lại khi có nhầm lẫn.

## Implementation Decisions

### Quyền

- Không có quyền mới. Khai hộ cần Capability `MEMBERS` và theo đúng luật "ai được sửa hàng nào" của Sửa thành viên:
  - Admin: mọi hàng của Guild đang mở.
  - Đương Gia: hàng trong Guild của mình, trừ hàng của Admin và Đương Gia.
  - Quản lý: chỉ hàng của Bang chúng.
- Luật này chỉ xét hàng đang mở. **Người kia** là bất kỳ thành viên nào cùng Guild, kể cả Quản lý, Đương Gia và Admin.
- API tự kiểm quyền. Việc ẩn nút trên web chỉ để đỡ gây nhầm.
- Module thành viên vẫn là nơi duy nhất giữ luật sửa hàng. Module Bond hỏi module đó, không chép lại luật.

### API

- Module Bond có thêm hai việc trên một thành viên của Guild đang mở: đọc Bond của họ, và lưu thay đổi.
- Yêu cầu lưu mang **hai danh sách: người thêm và người gỡ**, không mang danh sách cuối cùng. Lý do như trong
  `bond.md`: ghi đè từ một hộp thoại cũ sẽ xóa mất Bond vừa được người khác khai.
- Lưu được tất cả hoặc không lưu gì. Bị từ chối khi người được thêm là chính thành viên đó hoặc không cùng Guild,
  hoặc khi một người nằm ở cả hai danh sách.
- Thêm Bond đã có, hoặc gỡ Bond không còn, là thành công và không đổi gì.
- Kết quả trả về là danh sách Bond của thành viên đó sau khi lưu.
- Schema nằm trong `packages/shared`. Bảng Bond giữ nguyên, không có migration.

### Nhật ký

- Mỗi lần khai hộ thành công là một dòng: người sửa, thành viên được sửa, dữ liệu gửi lên, và tên những người có
  Bond với thành viên đó trước và sau khi lưu.
- Người quản lý mở hàng của chính mình là tự khai, nên không ghi, như trên trang điểm danh.
- Lần bị từ chối vì thiếu quyền được ghi theo cơ chế chung hiện có.

### Giao diện

Chủ app chọn bản C của bản thử (nút riêng ở mỗi hàng) và yêu cầu thêm nút Lưu.

- **Nút** là icon bắt tay hình trái tim, đứng trước nút Sửa, có tooltip "Nhất Tuyến Khiên của <tên>". Nút hiện ở
  đúng những hàng có nút Sửa.
- **Hộp thoại** có tiêu đề "Nhất Tuyến Khiên của <tên>", câu "Người được chọn cũng tự được nối. Thay đổi có hiệu lực
  khi bấm Lưu.", ô "Thêm người", danh sách, và nút Lưu.
- Ô "Thêm người" có tìm theo tên, và không liệt kê chính thành viên đó hay người đã có trong danh sách.
- **Dòng sắp thêm** có viền nét đứt màu ngọc và chữ "sẽ thêm"; bấm X thì dòng biến mất.
- **Dòng sắp gỡ** ở nguyên chỗ, tên bị gạch ngang, có chữ "sẽ gỡ" và nút hoàn tác.
- Mỗi lần mở đều đọc lại danh sách mới nhất. Đang tải thì hiện khung chờ; tải lỗi thì báo lỗi và có nút thử lại.
- Lưu xong thì báo thành công và đóng hộp thoại. Lưu lỗi thì hộp thoại vẫn mở, giữ các lựa chọn, và hiện lý do.
- Bấm Lưu khi chưa đổi gì thì chỉ đóng hộp thoại: không gửi, không báo, không ghi Nhật ký.
- Sau khi lưu, màn xếp đội hình và danh sách "của tôi" trên trang điểm danh dùng dữ liệu mới.
- Form "Sửa thành viên" và hộp thoại tự khai trên trang điểm danh giữ nguyên.

## Testing Decisions

- Test tốt chỉ kiểm hành vi nhìn từ ngoài: ai được nối với ai, ai bị từ chối, người dùng thấy gì.
- Ba điểm test, đều đã có sẵn trong dự án:
  1. **Service của module Bond**, Prisma giả: từng vai với từng loại hàng, người kia là Đương Gia, thêm và gỡ trong
     một lần lưu, một người không hợp lệ thì không lưu gì, Bond khai xen giữa không bị mất. Mẫu: test hiện có của
     service này.
  2. **Controller và Nhật ký**: cần Capability `MEMBERS`; khai hộ có ghi tên trước và sau; hàng của chính mình không
     ghi. Mẫu: test của controller Bond và của bộ ghi Nhật ký.
  3. **Bảng Quản lý thành viên trên web**: nút theo quyền, "sẽ thêm", "sẽ gỡ", hoàn tác, lưu, lưu lỗi, đóng khi chưa
     lưu, lưu khi chưa đổi gì. Mẫu: test của bảng này và của nút tự khai.
- Kiểm tay trên trình duyệt: hàng ba nút trên điện thoại, và giao diện tối. Bản thử mới được xem ở 1440x900, nền sáng.

## Out of Scope

- Khai Bond ngay trong lúc "Thêm thành viên": đề xuất để sau, chủ app không phản đối (2026-12-25).
- Khai hộ từ Discord: nút trên Discord vẫn chỉ sửa Bond của người bấm. Chủ app chỉ yêu cầu ở chỗ quản lý thành viên.
- Bond giữa hai Guild, và giới hạn số Bond: giữ theo `bond.md`.

## Further Notes

- Quản lý không khai hộ được cho một Quản lý khác từ hàng của người đó. Nếu người kia là Bang chúng thì khai từ hàng
  của Bang chúng, vì Bond không có chiều.

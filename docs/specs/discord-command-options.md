# Bớt tham số cho lệnh Discord

Status: approved (2026-12-24)

Decisions after approval: docs/decisions/discord-command-options.md

Thuật ngữ theo [`GLOSSARY.md`](../../GLOSSARY.md). **Role phái** là role Discord đánh dấu lưu phái của
một người, dùng chung cho cả Liên đoàn. **Kênh phái** là channel chat của một lưu phái, riêng từng bang.

## Problem Statement

Lệnh Discord hỏi những thứ bot đã biết hoặc web đã lưu, nên người gõ rối và dễ chọn nhầm:

- Option `bang` hiện cho mọi người, nhưng chỉ Admin dùng được. Người khác chọn thì bot âm thầm bỏ qua.
- `/chao-mung` bắt chọn kênh phái bằng tay, vì chưa có chỗ nào lưu kênh phái.
- `/cau-hinh-kenh` làm lại việc của tab "Bang hội" trong Thiết lập.
- Khi tham số sai hoặc thiếu, nhiều lệnh trả câu chung "Có lỗi xảy ra. Thử lại sau hoặc điểm danh trên
  web.", nên người gõ không biết phải làm gì.

## Solution

Người gõ chỉ nhập thứ bot không tự biết. Kênh phái được cấu hình một lần trên web. Tham số không hợp lệ
thì bot trả lời riêng người gõ: sai ở đâu và làm gì tiếp.

| Lệnh | Trước | Sau |
|---|---|---|
| `/ping`, `/diem-danh` | không có | không đổi |
| `/pov` | `tran`, `link` | không đổi |
| `/chao-mung` | `nguoi`, `luu-phai`, `bang` | `nguoi` |
| `/diem-danh-ho` | `nguoi`, `bang` | `nguoi` |
| `/thong-bao` | `bang` | không có |
| `/nhac-diem-danh` | `pham-vi`, `bang` | `pham-vi` (không bắt buộc) |
| `/cau-hinh-kenh` | `muc-dich`, `bang` | gỡ lệnh |
| `/khao-sat-luu-phai` (đang tắt) | `bang` và option riêng | bỏ `bang` |

## Flows

### `/chao-mung` chọn bang và kênh phái thế nào?

```mermaid
flowchart TD
  A["/chao-mung nguoi"] --> B{Người gõ là Admin?}
  B -- Không --> G[Bang của người gõ]
  B -- Có --> C{Người mới có hồ sơ?}
  C -- Có --> H[Bang trong hồ sơ]
  C -- Không --> D{Có đúng một role bang?}
  D -- Có --> R[Bang của role đó]
  D -- Không --> G
  G --> K{Biết lưu phái?}
  H --> K
  R --> K
  K -- "Đúng một role phái, hoặc lưu phái trong hồ sơ" --> L{Bang đã chọn kênh phái đó?}
  K -- Không --> N[Lời chào không có dòng lưu phái]
  L -- Có --> M[Lời chào có dòng lưu phái]
  L -- Chưa --> N
```

## User Stories

1. Là người được cấp lệnh, tôi muốn `/chao-mung` chỉ hỏi người mới, để không chọn nhầm kênh phái.
2. Là người mới, tôi muốn lời chào dẫn đúng kênh phái của mình trong bang mình.
3. Là người mới chưa có role phái, tôi muốn vẫn nhận lời chào, chỉ thiếu dòng lưu phái.
4. Là Admin, tôi muốn chào người của bang kia mà lời chào dẫn kênh của bang đó, không phải chọn bang.
5. Là Admin, tôi muốn điểm danh hộ người của bang kia mà không phải chọn bang.
6. Là Manager hoặc Đương Gia, tôi muốn không thấy option `bang` vốn không có tác dụng với mình.
7. Là Admin hoặc Đương Gia, tôi muốn chọn kênh cho từng lưu phái của bang trong tab "Bang hội".
8. Là Admin, tôi muốn hai bang có bộ kênh phái riêng.
9. Là Admin hoặc Đương Gia, tôi muốn form cấp quyền không còn ô `/cau-hinh-kenh`.
10. Là Admin, tôi muốn thông báo thiếu kênh chỉ tới Thiết lập, không nhắc lệnh đã gỡ.

11. Là người gõ lệnh, tôi muốn biết tham số nào sai và cách sửa, để tự xử lý mà không phải hỏi Admin.
12. Là người gõ lệnh, tôi muốn được báo khi lệnh đã gỡ hoặc đã đổi, thay vì một lỗi chung.

## Implementation Decisions

**Bỏ `bang`**

- Mọi lệnh chạy trong bang của người gõ, trừ hai lệnh có `nguoi`.
- `/diem-danh-ho`: Admin theo bang của người được điểm danh. Người khác vẫn bị từ chối khi người đó
  thuộc bang khác, và câu từ chối không còn nhắc option `bang`.
- `/chao-mung`: Admin theo hồ sơ của người mới, rồi role bang của họ, rồi bang của Admin. Người khác
  luôn dùng bang của mình.
- `/thong-bao` và `/nhac-diem-danh`: Admin không còn chạy được cho bang kia. Người có quyền ở bang đó
  tự gõ.
- Xoá danh sách bang viết cứng của option `bang` và phần nhận bang được yêu cầu khi bot xác định người gõ.
- Nhật ký của dòng gõ lệnh ghi vào bang của người gõ, kể cả khi Admin thao tác cho người bang kia.

**Kênh phái**

- Bảng mới, khoá `(bang, lưu phái)`, giữ id channel. Lưu phái chưa chọn thì không có dòng. Hai lưu phái
  được dùng chung một channel.
- Cấu hình Discord của bang (đọc và lưu) có thêm một mục đủ tám lưu phái, null là chưa chọn. Lưu chung
  một transaction với role và bảy kênh hiện có.
- Quyền không đổi: ai sửa được kênh của bang thì sửa được kênh phái.
- Bot chỉ dẫn link tới kênh phái, không đăng vào đó, nên danh sách chọn có cả forum và media.
- Web: khối "Kênh phái" trong tab "Bang hội", cùng dạng với khối "Role phái", dùng chung thanh lưu.

**`/chao-mung` tự biết lưu phái**

- Role của người mới lấy từ dữ liệu Discord gửi kèm option `nguoi`, không gọi thêm API nào.
- Đúng một role phái thì dùng role đó. Không có hoặc có nhiều role phái thì dùng lưu phái trong hồ sơ.
  Vẫn không biết, hoặc bang chưa chọn kênh phái đó, thì bỏ dòng "Chat lưu phái".
- Quy tắc "đúng một role" dùng chung với lúc đăng nhập, không viết lại lần hai.
- Thiếu một trong ba kênh Bang chiến, Nghịch Thuỷ Hàn, Khám acc thì vẫn từ chối như hiện nay.

**Gỡ `/cau-hinh-kenh`**

- Xoá lệnh, test của lệnh và phần ghi từng kênh chỉ lệnh này dùng.
- Xoá quyền `CAU_HINH_KENH` khỏi enum. Migration gỡ quyền này khỏi thành viên đang có trước khi đổi
  kiểu enum; các quyền khác của họ giữ nguyên.
- Tin gửi thử lúc cấu hình kênh mất theo lệnh. Web không gửi thử.

**Báo lỗi tham số**

- Mọi câu báo lỗi chỉ người gõ thấy, nêu tham số sai và việc cần làm. Lệnh bị từ chối không đăng gì vào
  kênh.
- Chi tiết kỹ thuật chỉ nằm trong log; câu trả lời không nhắc lệnh terminal.

| Tình huống | Câu trả lời |
|---|---|
| Thiếu tham số bắt buộc, hoặc giá trị không có trong danh sách | Thiếu hoặc sai mục "<tham số>" của /<lệnh>. Tải lại Discord (Ctrl+R) rồi gõ lại lệnh; vẫn lỗi thì báo Admin. |
| Lệnh không còn tồn tại | Lệnh /<lệnh> không còn dùng được. Tải lại Discord (Ctrl+R) để cập nhật danh sách lệnh. |
| `/cau-hinh-kenh` đã gỡ nhưng Discord còn hiện | Lệnh này đã gỡ. Chọn kênh trên web: Thiết lập, tab "Bang hội". |
| `nguoi` là bot | <người> là bot. Chọn một thành viên. |
| `/chao-mung`: `nguoi` không ở trong server | Người này không còn trong server. Chọn một người đang ở trong server. |
| `/diem-danh-ho`: `nguoi` chưa có nhân vật | <người> chưa được gán nhân vật nào. Gán Discord cho nhân vật trên web: Thiết lập, tab "Thành viên". |
| `/diem-danh-ho`: `nguoi` thuộc bang khác, người gõ không phải Admin | Người này thuộc bang khác. Bạn chỉ điểm danh hộ được người trong bang mình. |
| `/pov`: `tran` không hợp lệ | Trận không hợp lệ. Gõ vài chữ ở mục "tran" rồi chọn một trận trong danh sách gợi ý. |
| `/pov`: `link` không hợp lệ | Giữ câu hiện có: Link không hợp lệ. Dán một link bắt đầu bằng http hoặc https. |

- Chưa có role phái hoặc chưa chọn kênh phái không phải lỗi tham số: lời chào vẫn đăng, thiếu dòng lưu
  phái.

## Testing Decisions

- Test hành vi bên ngoài: payload Discord vào, tin nhắn ra. Không test hàm nội bộ.
- Điểm test đã có sẵn, không thêm điểm mới: `execute` của từng lệnh với `deps` giả, service cấu hình
  bang, integration test cấu hình Discord trên database thật, và component test của tab "Bang hội".
- Một test duyệt mọi lệnh đã đăng ký và khẳng định không lệnh nào còn option `bang`.
- Mỗi dòng của bảng báo lỗi có một test: đúng câu, chỉ người gõ thấy, không đăng gì vào kênh.
- Migration gỡ quyền được thử trên database local có thành viên giữ `CAU_HINH_KENH`.

## Out of Scope

- Option của `/pov`: bot không tự biết trận và link.
- Bật lại `/khao-sat-luu-phai`.
- Gửi thử tin khi lưu kênh trên web.

## Further Notes

- Spec này thay các yêu cầu cũ trong [`federation.md`](federation.md): user story 44 (option `bang`), và
  mục "Discord bot" nói về `bang` và `/cau-hinh-kenh`. Người dùng quyết định ngày 2026-12-24.
- Sau deploy phải chạy tay `discord:register` cho production. Trước lúc đó Discord còn hiện option cũ:
  bot bỏ qua `bang`, nên Admin không được chọn bang trong khoảng này.
- Chọn kênh phái cho từng bang trên web sau deploy. Chưa chọn thì lời chào chỉ thiếu dòng lưu phái.

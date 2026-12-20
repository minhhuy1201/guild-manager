# Khách trong đội hình scrim

- **Status:** approved
- **Ngày:** 2026-12-21
- **Decisions after approval:** `docs/decisions/scrim-guests.md`

Thuật ngữ theo `GLOSSARY.md`: **Guest** (UI "Khách"), **Guild**, **Member**, **Manager**,
**Capability**, **Team notice**, **Formation announcement**.

## Problem Statement

Scrim không phải lúc nào cũng đủ người trong bang. Người xếp đội hay mượn người ngoài bang vào đánh
cùng, nhưng team builder chỉ cho xếp Member đã điểm danh "Có". Người ngoài bang không có nhân vật
trong app, không có Discord ID, và không nên trở thành Member chỉ để đứng một ô trong đội hình. Hiện
người xếp đành ghi tên họ vào ghi chú của ô, nên ô đó không có lưu phái, không đếm vào lực lượng lưu
phái, và không hiện như một người trong ảnh thông báo.

## Solution

Mỗi Guild có một **danh sách Khách** dùng lại qua nhiều ngày scrim, tối đa 50 Khách. Một Khách chỉ
có tên và lưu phái. Khách không đăng nhập, không điểm danh, không có Discord ID, không xuất hiện ở
danh sách thành viên, điểm danh, đua mèo, khảo sát lưu phái hay POV.

Trong team builder, khi đang mở một ngày scrim, pool có thêm mục "Khách":

- Nút "+ Thêm khách" mở form tên và lưu phái. Lưu ngay, không chờ nút Lưu đội hình.
- Bấm thẻ Khách để sửa tên hoặc lưu phái, hoặc xoá Khách. Cũng lưu ngay.
- Thẻ Khách giống thẻ Member, có thêm nhãn "Khách". Kéo thả vào ô như Member, và việc xếp ô đi theo
  bản nháp và nút Lưu như Member.
- Mọi Khách của Guild đều có trong pool của mọi ngày scrim, vì Khách không điểm danh. Khách đã đứng
  trong trận đang xem hiện là "đã xếp", như Member.

Ngày bang chiến không có mục "Khách", và API từ chối lưu một đội hình bang chiến có Khách.

Đổi tên hoặc lưu phái của Khách thì mọi đội hình có Khách đó hiện giá trị mới, kể cả ngày đã đánh.
Xoá Khách thì mọi ô Khách đó đứng trở thành trống, kể cả ngày đã đánh; ghi chú của ô vẫn giữ. Đây là
cùng hành vi với xoá Member.

Ảnh thông báo đội hình hiện tên Khách như tên Member. Team notice (Nhắn riêng) không gửi cho Khách và
không liệt kê Khách trong báo cáo gửi lỗi.

## Flows

### Người xếp đội dùng Khách thế nào trên một ngày?

```mermaid
flowchart TD
    open["Mở team builder, chọn một ngày"] --> kind{"Ngày bang chiến?"}
    kind -->|có| warPool["Pool chỉ có Member điểm danh Có"]
    kind -->|không, scrim| scrimPool["Pool: Member điểm danh Có + mục Khách"]:::new
    scrimPool -->|"+ Thêm khách: tên, lưu phái"| create["Lưu Khách ngay vào danh sách của Guild"]:::new
    scrimPool -->|bấm thẻ Khách| edit["Sửa tên, lưu phái, hoặc xoá, lưu ngay"]:::new
    create --> dup{"Trùng tên hoặc đã đủ 50?"}:::new
    dup -->|có| err["Báo lỗi, không lưu"]:::new
    dup -->|không| scrimPool
    edit --> scrimPool
    scrimPool -->|kéo Member hoặc Khách vào ô| draft["Bản nháp đội hình"]
    warPool -->|kéo Member vào ô| draft
    draft -->|Lưu| save["Lưu đội hình của ngày"]
    classDef new stroke-width:3px,stroke-dasharray:4 2
```

### Lưu đội hình có Khách thì API làm gì?

```mermaid
flowchart TD
    put["Nhận đội hình của ngày + version"] --> stale{"Version còn hiện hành?"}
    stale -->|không| conflict["412, web hỏi tải lại hoặc ghi đè"]
    stale -->|có| hasGuest{"Có ô chứa Khách?"}:::new
    hasGuest -->|không| filter["Bỏ Member không còn thuộc Guild"]
    hasGuest -->|có| war{"Ngày bang chiến?"}:::new
    war -->|có| reject["400 tiếng Việt, không ghi gì"]:::new
    war -->|không| filterGuest["Bỏ Khách không thuộc danh sách của Guild"]:::new
    filterGuest --> filter
    filter --> write["Ghi các ô: Member hoặc Khách, không bao giờ cả hai"]
    write --> bump["Tăng version của ngày"]
    classDef new stroke-width:3px,stroke-dasharray:4 2
```

### Xoá Khách thì các ô của Khách ra sao?

```mermaid
flowchart LR
    del["Xoá một Khách"]:::new -->|ô của Khách, không ghi chú| gone["Xoá dòng ô"]:::new
    del -->|ô của Khách, có ghi chú| keep["Ô trống, giữ ghi chú"]:::new
    del -.->|không đổi| ver["Version đội hình các ngày giữ nguyên"]
    keep --> grid["Mọi ngày, kể cả ngày đã đánh"]
    gone --> grid
    classDef new stroke-width:3px,stroke-dasharray:4 2
```

## User Stories

1. Là người xếp đội (có Capability TEAM_BUILDER), tôi muốn thêm một Khách chỉ với tên và lưu phái,
   để lấp chỗ trống trong đội hình scrim khi bang thiếu người.
2. Là người xếp đội, tôi muốn danh sách Khách được giữ cho các ngày scrim sau, để không phải gõ lại
   người quen đánh cùng.
3. Là người xếp đội, tôi muốn sửa tên hoặc lưu phái của Khách, để sửa lỗi gõ hoặc khi Khách đổi
   lưu phái.
4. Là người xếp đội, tôi muốn xoá Khách không còn đánh cùng, để danh sách không phình to.
5. Là người xếp đội, tôi muốn kéo Khách vào ô như kéo Member, để không phải học thao tác mới.
6. Là người xếp đội, tôi muốn thẻ Khách có nhãn "Khách", để phân biệt với Member trùng tên.
7. Là người xếp đội, tôi muốn bộ đếm lưu phái trong pool tính cả Khách, để thấy đội hình đã đủ lưu
   phái chưa.
8. Là người xếp đội, tôi muốn Khách không bị đánh dấu "Đã báo nghỉ trận này", vì Khách không điểm
   danh.
9. Là người xếp đội, tôi muốn một Khách xếp được ở cả trận 1 và trận 2 của cùng ngày, như Member.
10. Là người xếp đội, tôi muốn thêm/sửa/xoá Khách mà không mất bản nháp đội hình đang sửa dở.
11. Là người xếp đội, tôi muốn sao chép đội hình từ một ngày scrim sang ngày scrim khác giữ cả Khách
    và vị trí của họ.
12. Là người xếp đội, tôi muốn sao chép hoặc điền sẵn đội hình vào ngày bang chiến thì ô của Khách
    trống ra và được đếm vào số người bị bỏ, để bang chiến không bao giờ có Khách.
13. Là người xếp đội, tôi muốn ngày bang chiến không có mục "Khách", để không xếp nhầm.
14. Là người xếp đội, tôi muốn thấy lỗi rõ ràng khi thêm Khách trùng tên (không phân biệt hoa
    thường) với một Khách khác của Guild.
15. Là người xếp đội, tôi muốn thấy lỗi rõ ràng khi Guild đã có 50 Khách.
16. Là người xếp đội, tôi muốn ảnh thông báo đội hình hiện tên Khách như mọi người khác.
17. Là người xếp đội, tôi muốn Nhắn riêng bỏ qua Khách mà không coi đó là lỗi gửi.
18. Là Admin, tôi muốn API từ chối đội hình bang chiến có Khách, kể cả khi client cũ hoặc lỗi gửi lên.
19. Là người xếp đội của Guild A, tôi không thấy và không xếp được Khách của Guild B.
20. Là Member, tôi không thấy Khách ở danh sách thành viên, điểm danh, đua mèo hay khảo sát.
21. Là người xếp đội, tôi muốn xoá Khách đang đứng trong đội hình thì ô đó trống ra nhưng ghi chú
    của ô vẫn còn.

## Implementation Decisions

- **Mô hình dữ liệu.** Bảng mới `Guest`: id, Guild (Restrict, như các bảng cấu hình theo Guild),
  tên, lưu phái (`GuildClass` có sẵn), thời điểm tạo và sửa. Tên trùng được chặn bằng một cột khoá
  đã chuẩn hoá (trim, chữ thường) có unique theo `(guildId, khoá)`, để DB giữ luật chứ không chỉ
  service.
- **Ô đội hình trỏ vào Member HOẶC Khách.** `FormationSlot` thêm cột `guestId` nullable, khoá ngoại
  tới `Guest` với `SetNull`, có index, giống `characterId`. Một check constraint viết tay trong
  migration cấm một ô có cả hai. Luật "ô trống và không ghi chú thì không có dòng" giữ nguyên: xoá
  Khách xoá các ô không ghi chú của Khách đó trong cùng transaction, còn lại do `SetNull` làm trống.
- **Không dùng dòng `Character` cho Khách.** Đã cân nhắc và bỏ: `Character` đi vào danh sách thành
  viên, điểm danh, đua mèo, khảo sát, đăng nhập, POV; mỗi nơi phải lọc Khách.
- **Wire format.** `slots` vẫn là `slotId -> occupant id` dạng chuỗi, nên các hàm assign, diff,
  undo, copy trên web vẫn coi id là chuỗi mờ. Khách được mã hoá thành `guest:<guestId>`; id Member là
  slug không chứa dấu `:` nên không trùng. `packages/shared` sở hữu hàm mã hoá và hàm parse trả về
  union có tag (`member` | `guest`), và mọi nơi phân nhánh theo tag kết thúc bằng `assertNever`.
- **API danh sách Khách.** Thuộc module team-builder, dưới cùng guard Capability TEAM_BUILDER như
  controller team-builder: đọc danh sách, tạo, sửa (tên và/hoặc lưu phái), xoá. Mọi truy vấn lọc theo
  Guild đang hoạt động; id của Guild khác trả 404. Schema request và response nằm trong
  `packages/shared`. Tên: trim, 1-50 ký tự, cùng giới hạn tên Member; giới hạn 50 ký tự và trần 50
  Khách là hằng số có tên. Trùng tên trả 409; chạm trần trả 409; thông báo lỗi tiếng Việt.
- **Lưu đội hình.** Ngày bang chiến có bất kỳ occupant Khách nào: trả 400, không ghi gì. Ngày scrim:
  occupant Khách không thuộc danh sách Khách của Guild bị bỏ lặng lẽ, cùng luật đang áp dụng cho Member
  vừa bị xoá. Đọc đội hình trả Khách ở dạng `guest:<id>`.
- **Xoá và sửa Khách không tăng `formationVersion`.** Giống xoá Member. Bản nháp đang mở vẫn lưu
  được; Khách đã bị xoá trong bản nháp bị bỏ khi lưu.
- **Không đổi:** `teamOf`/POV, `releaseCharacterFromSession` (điểm danh "Không", báo nghỉ), chuyển
  Guild của Member, dọn đội hình cũ theo tuần (Khách nằm ở danh sách Guild nên không bị dọn, chỉ ô bị
  dọn). Các luồng này chỉ chạm Member.
- **Team notice.** Bỏ qua occupant Khách trước khi tra roster, nên Khách không rơi vào nhóm "Chưa có
  Discord ID" hay "không điểm danh".
- **Web, pool.** Danh sách Khách lấy từ API Khách bằng một hook riêng trong feature team-builder.
  Bảng tra occupant dùng để render gộp Member và Khách. Khách không bao giờ vào `absentIds`. Bộ đếm lưu
  phái cộng Khách trên ngày scrim. Mục "Khách" và form chỉ render khi `activeSession.isGuildWar` sai.
- **Web, sao chép và điền sẵn.** Khi đích là ngày scrim, occupant Khách được giữ (không qua bộ lọc
  điểm danh). Khi đích là ngày bang chiến, ô Khách bị làm trống và cộng vào số người bị bỏ.
- **Web, ảnh thông báo.** Thẻ Khách render tên và lưu phái như Member, kèm nhãn "Khách".

## Testing Decisions

- Test hành vi nhìn từ ngoài: đầu vào HTTP và trạng thái DB, hoặc props và thứ hiện trên màn hình.
  Không test cấu trúc nội bộ.
- **Seam API: integration test của team-builder** (cạnh `team-builder.int-spec.ts`): CRUD Khách
  (trùng tên, trần 50, Guild khác 404), lưu và đọc đội hình scrim có Khách, từ chối bang chiến có
  Khách, xoá Khách làm trống ô và giữ ghi chú, Khách lạ bị bỏ khi lưu.
- **Seam shared:** unit test hàm mã hoá/parse occupant.
- **Seam API, team notice:** unit test `placementsOf` (đã có spec) bỏ qua Khách.
- **Seam web:** unit test Vitest cho `lib` thuần (copy-match, prefill, pool, đếm lưu phái) và test
  component cho mục "Khách" (thêm, sửa, xoá, ẩn trên bang chiến), theo tiền lệ trong
  `features/team-builder/**/__tests__`.

## Out of Scope

- Màn quản lý Khách trong Thiết lập. User quyết định (R2-Q4): chỉ quản lý trong team builder.
- Giữ lịch sử của Khách đã xoá (ẩn thay vì xoá). User chọn xoá hẳn như Member (R2-Q2).
- "Lần cuối được xếp" để dọn danh sách. Đề xuất để sau, user không kéo vào.
- Khách ở điểm danh, POV, đua mèo, khảo sát: không bao giờ, theo định nghĩa Guest.

## Further Notes

- Prisma enum không đổi (`GuildClass` dùng lại). Migration có một check constraint viết tay; sau
  migration cần kiểm tra grant của Data API (`docs/production.md` §5).
- Gốc quyết định: phiên grill ngày 2026-12-21 (Q1 = danh sách Khách theo Guild, các câu còn lại theo
  đề xuất, trần 50 Khách).

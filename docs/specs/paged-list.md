# Danh sách phân trang ở server, áp dụng đầu tiên cho màn POV

Status: approved (2026-12-17)

Decisions after approval: docs/decisions/paged-list.md

Thuật ngữ theo [`GLOSSARY.md`](../../GLOSSARY.md). Spec này mở rộng [`docs/specs/pov.md`](pov.md)
(user story 13 và 17); entry tương ứng nằm trong [`docs/decisions/pov.md`](../decisions/pov.md).

## Problem Statement

Màn `/pov` tải mọi ngày đánh đã bắt đầu và mọi POV của tôi trong một lần, rồi vẽ hết thành một cột
dài. Danh sách ngày đánh tăng mỗi tuần và không bao giờ ngắn lại. Thành viên muốn tìm trận đánh với
một đối thủ, hay chỉ xem các GW, phải cuộn tay qua cả những ngày không có POV nào. Không có phân
trang, không có bộ lọc, và chọn tab "Của tôi" rồi rời trang là mất.

Các danh sách khác cũng tăng mãi (tactic, sự kiện đua mèo) sẽ gặp cùng vấn đề. Hiện mỗi endpoint
trả một mảng trơn, nên mỗi chỗ sẽ phải tự nghĩ cách phân trang riêng.

## Solution

Một contract **danh sách phân trang** dùng chung cho cả API và web: client gửi số trang, cỡ trang và
bộ lọc; server lọc, sắp xếp, cắt trang trong database và trả về một trang kèm tổng số dòng. Web có
một hook dùng chung đọc trang và bộ lọc từ URL, gọi API, và đưa thẳng vào thanh phân trang có sẵn.

Màn `/pov` là nơi áp dụng đầu tiên:

- Tab "Tất cả" có ô tìm theo đối thủ, chọn loại buổi (Tất cả / GW / Scrim), công tắc "Chỉ ngày có
  POV", nút "Xoá bộ lọc", và thanh phân trang dưới danh sách.
- Tab "Của tôi" có chọn loại buổi, nút "Xoá bộ lọc" và thanh phân trang.
- Tab, trang và bộ lọc nằm trên URL (`/pov?view=mine&kind=gw&page=2`): F5 giữ nguyên, Back từ một
  ngày đánh quay về đúng trang, và link gửi cho người khác mở ra đúng chỗ.

## Flows

### Một trang danh sách đi từ URL tới database và quay lại thế nào?

```mermaid
sequenceDiagram
    actor M as Thành viên
    participant U as Thanh địa chỉ (URL)
    participant H as Hook danh sách phân trang
    participant A as API danh sách
    participant D as Database
    M->>U: mở /pov?kind=gw&page=2
    U->>H: tab, trang, cỡ trang, bộ lọc
    Note over H: field sai thì về mặc định của field đó
    H->>A: GET với page, pageSize, bộ lọc
    alt query sai (trang 0, cỡ 999, kind lạ)
        A-->>H: 400
    else query hợp lệ
        A->>D: lọc, sắp xếp có khoá phụ id, skip/take, count
        D-->>A: các dòng của trang + tổng sau lọc
        A-->>H: { items, total, page, pageSize }
    end
    H-->>M: danh sách + "x ngày đánh · trang 2/7"
```

### Đổi bộ lọc, đổi trang, hay gặp trang vượt thì màn đi qua những bước nào?

```mermaid
flowchart TD
    act{"Thành viên làm gì?"}:::new
    act -->|gõ ô tìm| wait["Chờ 300ms sau phím cuối"]:::new
    act -->|đổi loại buổi, Chỉ ngày có POV, cỡ trang, Xoá bộ lọc| reset["Về trang 1"]:::new
    act -->|đổi tab| clear["Xoá trang và mọi bộ lọc khác"]:::new
    act -->|bấm trang| keep["Giữ bộ lọc, đổi trang"]:::new
    wait --> reset
    reset --> write["Ghi URL bằng replace, bỏ giá trị mặc định"]:::new
    clear --> write
    keep --> write
    write --> fetch["Gọi API, trang cũ vẫn trên màn"]:::new
    fetch --> check{"items rỗng mà total > 0?"}:::new
    check -->|có, trang vượt| last["replace sang trang cuối có dữ liệu"]:::new
    last --> fetch
    check -->|không| show["Hiện trang mới"]:::new
    show --> empty{"total = 0?"}:::new
    empty -->|có, đang lọc| noMatch["Không ngày nào khớp bộ lọc"]:::new
    empty -->|có, không lọc| none["Chưa có ngày đánh nào bắt đầu"]
    classDef new stroke-width:3px,stroke-dasharray:4 2
```

## User Stories

1. As a member, I want the battle day list split into pages, so that the page stays short however many weeks the guild has played.
2. As a member, I want to see "x ngày đánh · trang 2/7", so that I know how much there is and where I am.
3. As a member, I want to jump to the first, previous, next or last page, so that I move through old weeks quickly.
4. As a member on a wide screen, I want numbered page buttons, so that I can jump to a page directly.
5. As a member on a phone, I want only the four arrows and the "trang x/y" text, so that the bar never overflows the screen.
6. As a member, I want to choose 10, 20 or 50 days per page, so that I trade scrolling for clicking as I like.
7. As a member, I want to search battle days by opponent, so that I find the day we fought a given guild.
8. As a member, I want the search to ignore upper and lower case, so that "thiên hạ" finds "Thiên Hạ".
9. As a member, I want the search to apply after I stop typing, so that the list does not reload on every key.
10. As a member, I want to filter battle days to GW only or Scrim only, so that I review the kind of battle I care about.
11. As a member, I want a "Chỉ ngày có POV" switch, so that days nobody recorded stop taking space.
12. As a member, I want "Chỉ ngày có POV" to count only POVs I am allowed to see, so that a day with only hidden POVs does not show up as empty after I open it.
13. As an Admin, I want "Chỉ ngày có POV" to count hidden POVs too, so that my view matches the counts I already see.
14. As a member, I want any filter change to take me back to page 1, so that I never land on an empty page after narrowing the list.
15. As a member, I want one "Xoá bộ lọc" button that clears every filter of the tab at once, so that I get back to the default view in one click.
16. As a member, I want "Xoá bộ lọc" visible but disabled while no filter is set, so that the bar does not shift when I set the first filter.
17. As a member, I want an empty result to say no day matches the filters, distinct from "no day has started yet", so that I know to loosen a filter.
18. As a member, I want "POV của tôi" split into pages too, so that my list stays short after months of submitting.
19. As a member, I want to filter "POV của tôi" to GW or Scrim, so that I find my GW recordings fast.
20. As a member, I want "POV của tôi" newest first, so that my latest recording is on top.
21. As a member, I want deleting the last POV on the last page to move me to the page before, so that I do not stare at an empty page.
22. As a member, I want the tab, page and filters kept in the address bar, so that a refresh keeps my place.
23. As a member, I want to open a battle day and press Back to return to the same page and filters, so that I continue where I was.
24. As a member, I want to send a link of a filtered list to a teammate, so that they see the same days.
25. As a member, I want a clean `/pov` address when nothing is filtered, so that the default link stays short.
26. As a member opening an old or hand-edited link with a wrong value (`pageSize=999`, `kind=abc`), I want the page to fall back to defaults for that value, so that a bad link still opens.
27. As a member opening a link to a page beyond the last one (`page=99`), I want to land on the last page that has data, so that the link still works after days were filtered or POVs deleted.
28. As a member switching between "Tất cả" and "Của tôi", I want the other tab's filters cleared, so that a filter never applies to a list it does not belong to.
29. As a member, I want Back to leave the POV page rather than undo my filters one by one, so that Back behaves like it does on the settings tabs.
30. As a member changing page, I want the current page to stay on screen until the next one arrives, so that the list does not flash a skeleton on every click.
31. As a member, I want the same days on a page every time I open it, even when two days share a start time, so that a day never shows on two pages or on none.
32. As a developer adding paging to another growing list (tactic, sự kiện đua mèo), I want a shared query shape, response shape and web hook, so that I only write the list's own filters and query.
33. As a developer, I want the allowed page sizes defined once for server and web, so that the size picker can never offer a size the API rejects.
34. As a developer, I want the API to reject a malformed page or filter with 400, so that a client bug surfaces instead of returning a wrong page.

## Implementation Decisions

**Contract dùng chung (`packages/shared`).**

- Một schema query phân trang: `page` (số nguyên ≥ 1, mặc định 1) và `pageSize` (chỉ nhận 10, 20 hoặc
  50, mặc định 10). Mặc định được gán ngay trong schema ở boundary, không rải `?? default` phía sau.
- Bộ cỡ trang `[10, 20, 50]` và cỡ mặc định chuyển từ web sang `packages/shared`; bộ chọn cỡ trang
  trên web đọc từ đó.
- Một factory dựng schema response cho một kiểu phần tử: `{ items, total, page, pageSize }`. `total`
  là số dòng sau khi lọc, trước khi cắt trang. Client tự tính số trang; server không trả `pageCount`.
- Kiểu phân trang là **offset** (trang + cỡ trang), không phải cursor: app đã có thanh phân trang đánh
  số trang và hiện tổng, và lượng dữ liệu của guild nhỏ.
- Mỗi danh sách có schema query riêng = schema phân trang mở rộng thêm bộ lọc của nó, cũng nằm trong
  `packages/shared`, bọc thành DTO bằng `createZodDto` trên API như `WeekStartQueryDto`.

**Endpoint POV.** Hai endpoint cũ đổi shape, không thêm endpoint mới:

- Danh sách ngày đánh nhận query: phân trang + `q` (chuỗi, cắt khoảng trắng, rỗng = không lọc) +
  `kind` (`all` | `gw` | `scrim`, mặc định `all`) + `hasPov` (boolean, mặc định false). Trả về trang
  `PovDaySummary`.
  - `q` khớp **chỉ đối thủ**, chứa chuỗi, không phân biệt hoa thường, giữ dấu. Tên buổi ("GW 13/12")
    do backend dựng lúc trả về, không phải cột, nên không tìm theo nó.
  - `kind` lọc theo loại buổi của ngày đánh (GW hay Scrim).
  - `hasPov` giữ ngày có ít nhất một POV chưa bị gỡ mà người gọi được xem: member không tính POV bị ẩn,
    Admin có tính, đúng như cách `povCount` đang đếm.
  - Chỉ ngày đã bắt đầu, như hiện tại. Sắp `dateTime` giảm dần, rồi `id` giảm dần.
  - `povCount` chỉ đếm cho các ngày của trang trả về.
- "POV của tôi" nhận query: phân trang + `kind`. Trả về trang `PovRow`, sắp `submittedAt` giảm dần, rồi
  `id` giảm dần. `kind` lọc theo loại buổi của ngày đánh chứa POV.
- Trang vượt quá trang cuối không phải lỗi: server trả `items: []` kèm `total` thật.
- Query sai (trang 0, cỡ 999, `kind` lạ) bị DTO trả 400.
- Lọc, sắp xếp và cắt trang chạy trong database (`skip` / `take` / `count`), không đọc hết rồi cắt trong
  bộ nhớ. Đọc ngày đánh đã bắt đầu theo trang là việc của module lịch đánh, qua public API của nó.

**Web.**

- Một hook danh sách phân trang dùng chung: nhận schema query của danh sách và hàm gọi API, đọc state
  từ URL, trả state cho thanh phân trang có sẵn cùng các handler đổi trang, đổi cỡ trang, đổi bộ lọc.
- **State nằm trên URL**, không trong Zustand. Đây là ngoại lệ có chủ đích với rule "filter trong
  Zustand"; rule web được sửa thành: danh sách phân trang ở server giữ trang và bộ lọc trên URL.
- Ghi URL bằng `router.replace` với `scroll: false` cho mọi thay đổi (tab, trang, cỡ trang, bộ lọc),
  như tab của màn cài đặt. Back rời màn, không lùi từng bước lọc.
- Giá trị bằng mặc định không ghi lên URL; `/pov` trơn là màn mặc định.
- Đọc URL theo từng field qua schema dùng chung: field sai thì lặng lẽ về mặc định của field đó, các
  field đúng vẫn giữ.
- Đổi bất kỳ bộ lọc nào hoặc cỡ trang thì về trang 1. Ô tìm kiếm ghi URL sau 300ms kể từ phím cuối,
  qua một hook debounce nhỏ tự viết (không thêm thư viện).
- Khi server trả trang rỗng mà `total` > 0 (trang vượt), hook `replace` sang trang cuối có dữ liệu.
- Đổi trang giữ trang cũ trên màn đến khi trang mới về (`keepPreviousData`), không hiện skeleton; skeleton
  chỉ cho lần tải đầu.
- Query key của POV chứa toàn bộ query, nên mỗi trang/bộ lọc là một cache riêng; các mutation POV vẫn
  làm mới theo prefix `pov` như hiện tại.
- Tab nằm trên URL dưới dạng `view=mine`; bỏ trống là "Tất cả". Đổi tab xoá mọi trang và bộ lọc khác.
- Thanh lọc theo pattern sẵn có: ô tìm có nút X, chọn loại buổi dùng select có nút X, "Xoá bộ lọc" ở cuối
  hàng luôn hiện, `disabled` khi chưa đặt gì. Thanh phân trang dùng thanh có sẵn, luôn hiện kể cả khi chỉ
  có một trang.
- Trạng thái rỗng tách hai câu: chưa có ngày đánh nào bắt đầu (không lọc gì) và không ngày nào khớp bộ
  lọc. "POV của tôi" cũng vậy.
- Nút "Về danh sách POV" trên màn một POV giữ nguyên `/pov` trơn; Back của trình duyệt mới là đường giữ
  bộ lọc.

**Không đổi.** Màn chi tiết một ngày (POV theo trận) không phân trang: số POV mỗi ngày bị chặn bởi số
thành viên nhân số trận. Gợi ý trận của `/pov` trên Discord không đổi.

## Testing Decisions

- Test hành vi nhìn thấy từ ngoài: query nào vào thì trang và tổng nào ra, URL nào thì màn hiện gì.
  Không test hình dạng nội bộ của hook hay tên biến.
- **Contract dùng chung:** schema query nhận mặc định, từ chối trang 0, cỡ ngoài bộ cho phép và `kind`
  lạ; factory response từ chối shape thiếu `total`.
- **API, `PovService`:** theo prior art `pov.service.spec.ts` (Prisma giả bằng `jest.fn`). Mỗi bộ lọc
  (`q`, `kind`, `hasPov` cho member và Admin) đi vào điều kiện truy vấn; `skip`/`take` đúng với trang;
  thứ tự có khoá phụ `id`; trang vượt trả `items: []` với `total` thật; `povCount` chỉ đếm cho ngày của
  trang. "POV của tôi" tương tự với `kind`.
- **API, controller/DTO:** theo prior art `pov.controller.spec.ts`; query sai bị 400.
- **Web, màn danh sách:** theo prior art `pov-list-screen.test.tsx` (hook và `next/navigation` giả). URL
  đọc ra đúng tab và bộ lọc; đổi bộ lọc gọi `replace` với URL gọn và trang 1; giá trị sai về mặc định;
  trang vượt `replace` sang trang cuối; "Xoá bộ lọc" `disabled` khi không lọc gì; hai câu rỗng khác nhau.
- **Web, phần thuần:** hàm đọc/ghi URL (bỏ mặc định, field sai về mặc định) test trực tiếp.

## Out of Scope

- **Áp contract cho danh sách tactic và sự kiện đua mèo.** User quyết định (2026-12-17) để thành task riêng
  sau feature này.
- **Phân cách danh sách theo tuần.** User quyết định (2026-12-17) để sau: phân trang ở server có thể cắt
  một tuần ra hai trang.
- **Lọc theo tháng hoặc khoảng ngày.** User quyết định (2026-12-17) không làm: mới nhất ở trên cộng phân
  trang là đủ.
- **Tìm theo tên buổi hoặc người nộp** trên danh sách ngày đánh: tên buổi không phải cột.
- **Phân trang kiểu cursor / cuộn vô hạn.** User chọn offset (2026-12-17).
- **Giữ bộ lọc khi bấm "Về danh sách POV"** trên màn một POV. User chọn giữ link trơn (2026-12-17).

## Further Notes

- Spec POV gốc vẫn đúng cho mọi thứ khác; spec này chỉ thay cách danh sách ngày đánh và "POV của tôi"
  được tải và lọc.
- Rule web về nơi giữ filter (`data-flow`) và bảng ở `docs/architecture.md` §7 cần thêm một dòng cho
  "danh sách phân trang ở server" trong cùng PR, để người thêm danh sách sau biết dùng contract này.

# Quyền xem POV và bỏ Insight

- **Status:** approved
- **Ngày:** 2026-12-17
- **Decisions after approval:** `docs/decisions/pov-view-grant.md`
- **Spec gốc:** [`docs/specs/pov.md`](pov.md), nhật ký [`docs/decisions/pov.md`](../decisions/pov.md)

Thuật ngữ theo `GLOSSARY.md`: **POV**, **POV view**, **Capability**, **Grant**, **Manager**, **Member**.

## Problem Statement

Hiện mọi thành viên mở được POV của mọi người. Admin muốn POV chỉ được xem bởi những người Admin
chọn, vì POV lộ đội hình và cách đánh của guild. Mọi người vẫn phải nộp POV như cũ, để Admin và người
được chọn có đủ tư liệu. Insight (ai đã xem POV nào) không còn cần, và nút Insight làm rối màn POV và
tin Discord.

## Solution

Thêm Capability **POV** (UI: "POV"), cấp cho từng Manager qua Grant có sẵn trong form thành viên. Admin
luôn có. Người có Capability POV có toàn quyền của Admin trên POV: xem danh sách ngày đánh, xem POV của
một ngày, mở mọi POV kể cả POV đã ẩn, đã xoá hoặc đã bị thay (kèm nhãn), và ẩn hoặc hiện lại POV.

Người không có Capability POV (Member, Manager chưa được tick) vẫn nộp POV bằng `/pov` trên Discord,
hoặc bằng nút "Nộp POV" ở tab "Của tôi" trên web (chọn trận trong danh sách trận gần đây, như `/pov`).
Họ vẫn thấy tab "Của tôi", vẫn mở và xoá POV của chính mình. Họ không thấy tab "Tất cả", không vào được
trang POV của một ngày, và mở POV của người khác thì thấy câu "Bạn chưa được cấp quyền xem POV" kèm
đường về "POV của tôi". API chặn, web chỉ ẩn phần không dùng được.

Tin POV trên Discord giữ nút "Xem POV". Insight bị bỏ trên web, trên API và trên tin Discord mới. Bấm
nút Insight trên tin Discord cũ thì bot trả lời riêng "Insight đã bỏ". App vẫn ghi POV view mỗi lần mở.

## Flows

### Ai mở được POV nào?

```mermaid
flowchart TD
    open["Mở trang một POV"] --> mine{"POV của chính mình?"}
    mine -->|có| ownState{"POV đang hiện?"}
    ownState -->|có| link["Nhận link, ghi POV view"]
    ownState -->|không| closed["Câu báo trạng thái: đã ẩn, đã xoá, đã bị thay"]
    mine -->|không| cap{"Có Capability POV?"}:::new
    cap -->|có| link
    cap -->|không| denied["Bạn chưa được cấp quyền xem POV, không ghi POV view"]:::new
    classDef new fill:#e6f4ea,stroke:#2e7d32
```

Người có Capability POV nhận link ở mọi trạng thái, như Admin trước đây.

### Thành viên đi qua các màn hình nào?

```mermaid
flowchart LR
    msg["Tin POV trên Discord"] -->|Xem POV| pov["Trang một POV"]
    msg -.->|Insight trên tin cũ| gone["Insight đã bỏ, ephemeral"]:::new
    list["/pov"] -->|có Capability POV| all["Tab Tất cả: các ngày đánh"]
    list --> mineTab["Tab Của tôi"]
    all --> day["Trang POV của một ngày"]
    day --> pov
    mineTab --> pov
    mineTab -->|Nộp POV| submit["Hộp thoại nộp POV: chọn trận gần đây, dán link"]:::new
    list -.->|không có Capability POV| mineTab
    classDef new fill:#e6f4ea,stroke:#2e7d32
```

## User Stories

1. As an Admin, I want to grant POV to a Manager by ticking "POV" in the member form, so that I choose who may watch POVs.
2. As an Admin, I want to untick POV, so that a person loses access at their next request.
3. As an Admin, I want to keep every POV power I have today, so that granting others takes nothing from me.
4. As a Manager with POV, I want to see the list of started battle days with POV counts, so that I find the day I need.
5. As a Manager with POV, I want to see one day's POVs grouped by match, so that I pick the POV to watch.
6. As a Manager with POV, I want to open any POV, so that I watch it in the app or follow its link.
7. As a Manager with POV, I want to see hidden, deleted and replaced POVs with their label, so that I have the same picture as an Admin.
8. As a Manager with POV, I want to open a hidden, deleted or replaced POV and get its link, so that I can still review it.
9. As a Manager with POV, I want to hide a POV and show it again, so that I can take down an unsuitable POV without waiting for an Admin.
10. As a Manager with POV, I want the day counts to include POVs only Admins counted before, so that the count matches what I see.
11. As a member, I want to submit a POV with `/pov` exactly as before, so that the guild still gets my POV.
12. As a member, I want to see my own POVs in "Của tôi", so that I know what I submitted.
13. As a member, I want to open my own visible POV, so that I can check the link works.
14. As a member, I want to delete my own POV, so that I can take back a wrong submission.
15. As any member, I want a "Nộp POV" button on "Của tôi" that lets me pick a recent match and paste a link, so that I can submit on the web without opening a battle day.
16. As any member, I want the match list in that dialog to show the same "GW 13/12 · trận 2" labels as `/pov`, so that I recognise the match.
17. As a member without POV, I want "/pov" to open straight on "Của tôi" with no "Tất cả" tab, so that I do not see a tab I cannot use.
18. As a member without POV, I want a day's POV page to send me to "Của tôi", so that a shared or old link does not show a broken page.
19. As a member without POV, I want opening someone else's POV to say "Bạn chưa được cấp quyền xem POV" with a way to "POV của tôi", so that I know it is a permission rule, not a bug.
20. As a member without POV, I want the "Xem POV" button on Discord to keep working for my own POV, so that I can check my submission from the message.
21. As a Manager without POV, I want the same view as a member, so that other Capabilities do not open POVs.
22. As an Admin, I want a refused opening not to be logged as a POV view, so that the view log only holds real views.
23. As an Admin, I want every allowed opening still logged as a POV view, so that I can still trace a leak in the data.
24. As a member, I want no Insight button on the POV page, so that the screen only shows what I can use.
25. As a member, I want new POV messages on Discord to carry only "Xem POV", so that the message stays simple.
26. As a member, I want pressing Insight on an old Discord message to tell me "Insight đã bỏ" privately, so that the button does not look broken.
27. As an Admin, I want the API to refuse POV lists and other people's POVs to anyone without POV, so that hiding a tab is not the only protection.

## Implementation Decisions

- **Capability mới `POV`.** Thêm giá trị `POV` vào enum Capability ở Prisma và ở `packages/shared`
  (hai nơi phải khớp), nhãn "POV" trong `CAPABILITY_LABEL`. Migration chỉ thêm một giá trị enum,
  không phá dữ liệu. Checklist Grant trong form thành viên đọc từ `CAPABILITY_LABEL`, nên ô tick mới
  hiện ra mà không cần sửa UI riêng. Luật hiện có giữ nguyên: Grant chỉ dành cho Manager, Member không
  có Capability, Admin luôn có.
- **Một quyết định duy nhất: `can(actor, Capability.POV)`.** Mọi chỗ trong phần POV đang hỏi "có phải
  Admin không" chuyển sang hỏi Capability POV: lọc POV đã ẩn hoặc đã gỡ ở danh sách ngày, chi tiết ngày
  và số đếm; mở POV ở trạng thái khác "đang hiện"; ẩn và hiện lại. Trên web, nút ẩn và nhãn trạng thái
  cũng theo Capability POV thay cho role Admin.
- **Người gọi phải mang theo Grant.** Phần POV đang nhận người gọi chỉ gồm id và role, không có
  Capability. Người gọi ở các route POV phải mang Capability của request (đã được đọc lại mỗi request),
  để Grant bị gỡ có hiệu lực ngay request sau.
- **API chặn theo Capability.**
  - Danh sách ngày đánh và chi tiết một ngày: cần Capability POV, thiếu thì `403`.
  - "POV của tôi" và xoá POV của mình: không đổi, ai cũng dùng được.
  - Mở POV: POV của chính mình thì như cũ (đang hiện thì nhận link; đã ẩn, đã xoá, đã bị thay thì nhận
    trạng thái). POV của người khác: có Capability POV thì nhận link ở mọi trạng thái; không có thì bị
    từ chối và không ghi POV view.
  - Ẩn và hiện lại: cần Capability POV.
- **Nộp POV trên web chuyển sang tab "Của tôi".** Trang POV của một ngày nay chỉ dành cho người có
  Capability POV, nên nút nộp ở đó không còn tới được mọi người. Thêm nút "Nộp POV" ở tab "Của tôi",
  ai cũng thấy. Hộp thoại cho chọn trận từ danh sách trận gần đây mà `/pov` trên Discord đang dùng, cùng
  nhãn trận, rồi gửi qua endpoint nộp POV hiện có (không đổi luật nộp). Danh sách trận này cần một
  endpoint `GET` mới cho web, ai đăng nhập cũng gọi được; kiểu dữ liệu một lựa chọn trận chuyển vào
  `packages/shared` vì nay nó đi qua mạng. Nút nộp ở trang ngày được bỏ, để chỉ còn một chỗ nộp trên web.
- **Web.**
  - `/pov`: không có Capability POV thì không hiện tab "Tất cả" và luôn mở "Của tôi", kể cả khi địa chỉ
    ghi `?view=all`.
  - Trang POV của một ngày: không có Capability POV thì chuyển về "Của tôi".
  - Trang một POV: khi API từ chối vì thiếu quyền, hiện khối "Bạn chưa được cấp quyền xem POV" kèm nút
    về "POV của tôi", cùng kiểu khối với POV đã ẩn hoặc đã xoá.
  - Bỏ nút Insight và mọi thứ chỉ phục vụ nó (hook, query key, hàm gọi API).
- **Bỏ Insight.**
  - Bỏ endpoint Insight và kiểu dữ liệu Insight trong `packages/shared`.
  - Tin POV mới trên Discord chỉ còn nút link "Xem POV".
  - Bấm nút Insight trên tin cũ: bot vẫn nhận ra `custom_id` cũ và trả lời ephemeral "Insight đã bỏ".
    Nếu không trả lời, Discord báo "This interaction failed".
  - Vẫn ghi POV view mỗi lần mở được phép. Bảng POV view giữ nguyên, không có chỗ nào đọc nó trên app.
- **Phân trang và bộ lọc** của danh sách ngày và "Của tôi" (spec `paged-list`) giữ nguyên.

## Testing Decisions

Test hành vi nhìn thấy từ ngoài, không test chi tiết cài đặt. Dùng 3 seam đã có, không thêm seam mới:

1. **Service POV ở API** (prior art: test service POV hiện có). Với ba loại người gọi (Admin, Manager có
   POV, Member hoặc Manager không có POV), kiểm tra: danh sách ngày và chi tiết ngày (cho phép hoặc `403`,
   có hay không có POV đã ẩn), mở POV của mình và của người khác ở từng trạng thái, POV view được ghi hay
   không, ẩn và hiện lại. Test Insight bị xoá cùng endpoint.
2. **Bot Discord** (prior art: test tin POV và test router tương tác). Tin POV mới chỉ có nút "Xem POV".
   Bấm Insight trên tin cũ thì nhận "Insight đã bỏ", ephemeral.
3. **Component web POV** (prior art: test màn POV, màn danh sách POV, màn POV của ngày). Tab "Tất cả" hiện
   hay ẩn theo Capability POV, `?view=all` không mở được khi thiếu quyền, khối "chưa được cấp quyền", nút
   ẩn theo Capability POV, không còn nút Insight, nút "Nộp POV" ở "Của tôi" chọn trận và gửi đúng trận.
   Endpoint danh sách trận mới được test ở seam 1 (controller POV, prior art: test controller POV hiện có).

Ngoài ra: test `can` hoặc test guard Capability có sẵn không cần thêm case riêng cho POV, vì `POV` là một
giá trị enum như các giá trị khác.

## Out of Scope

- **Cấp quyền xem POV cho Member mà vẫn giữ role Member.** User chọn dùng Grant có sẵn (chỉ Manager)
  thay cho cờ riêng từng người (2026-12-17).
- **Insight** (spec gốc, user story 11 và 21-26): user bỏ hẳn (2026-12-17).
- **Xoá dữ liệu POV view cũ hoặc bỏ việc ghi POV view.** User đồng ý giữ (2026-12-17): xoá bảng là
  migration phá dữ liệu, không lấy lại được.
- **Chặn nội dung tin POV trên Discord** (tên người nộp, trận). Tin vẫn đăng vào kênh POV như cũ; chỉ
  link mới bị chặn.
- Admin trong spec gốc là người duy nhất ẩn, hiện lại và thấy mọi POV (user story 29-30). User mở rộng
  các quyền đó cho Manager có Capability POV (2026-12-17); Admin không mất quyền nào.

## Further Notes

- Sau khi deploy, mọi Manager và Member mất quyền xem POV của người khác cho tới khi Admin tick POV cho
  họ. PR cần ghi rõ việc này.
- Capability "mỗi Capability gồm cả xem lẫn sửa trong khu vực đó" vẫn đúng với POV: xem, ẩn và hiện lại.
- Spec gốc `docs/specs/pov.md` là bản đã duyệt, giữ nguyên. Một entry trong `docs/decisions/pov.md` trỏ
  sang spec này.

## Sources

- `packages/shared/enums/capability.enum.ts:8-31`: enum Capability và `CAPABILITY_LABEL`.
- `packages/shared/lib/permissions.ts:24-35`: `can()`, Admin luôn được, Member không bao giờ được.
- `apps/api/prisma/schema.prisma:80-82`: `capabilities` rỗng trừ khi role là MANAGER.
- `apps/api/src/common/decorators/current-member.decorator.ts:7-10`: người gọi ở route POV chỉ có id và role.
- `apps/api/src/common/constants/auth.constant.ts:45-52`: `RequestActor` mang Capability, đọc lại mỗi request.
- `apps/api/src/modules/pov/pov.service.ts:252,279,314,402,438,455,517`: các chỗ hỏi `isAdmin`.
- `apps/api/src/modules/pov/pov.controller.ts`: endpoint Insight `GET :id/insight`.
- `apps/api/src/modules/discord-bot/pov-message.ts:16-60`: nút "Xem POV" và "Insight".
- `apps/api/src/modules/discord-bot/interaction-router.ts:332-343`: xử lý nút Insight.
- `apps/web/features/pov/components/pov-screen.tsx:75-116`: nút Insight và nút ẩn theo role Admin.
- `apps/web/features/pov/components/pov-day-screen.tsx:93`: nút nộp POV trên web chỉ nằm ở trang ngày.
- `apps/api/src/modules/pov/pov.service.ts:84,180`: `PovMatchChoice` và `recentMatches`, hiện chỉ bot gọi.
- `apps/web/features/pov/components/pov-list-screen.tsx:70-74`: tab "Tất cả" và "Của tôi".
- Commit `05c72c42`: `feat(auth): add manager role with per-member grants (#216)`.

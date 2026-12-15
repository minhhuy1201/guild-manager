# POV theo trận đánh

Status: approved (2026-12-15)

Decisions after approval: docs/decisions/pov.md

Thuật ngữ theo [`GLOSSARY.md`](../../GLOSSARY.md): **POV** là bản ghi hình một trận của một thành viên,
nộp dưới dạng link. **POV view** là một lần thành viên mở POV trong app. **Insight** là bảng tóm tắt
ai đã xem một POV.

## Problem Statement

Thành viên đang dán link POV thô (YouTube, link khác) thẳng vào Discord. Link trôi mất giữa các tin
nhắn, không biết POV nào thuộc trận nào, và không ai biết ai đã mở POV của mình. Admin muốn một chỗ
chỉ thành viên vào được để tìm POV theo từng trận, biết ai đã xem, và ẩn được POV không phù hợp.

**Tính năng này không chống leak.** App nhận mọi link, nên một link YouTube Unlisted lọt ra ngoài vẫn
xem được, và người đã rời guild vẫn giữ link họ từng mở. App chỉ kiểm soát *chỗ tìm* link và ghi lại
ai mở link trong app. Chống leak thật cần nguồn video đặt chế độ Restricted (Drive, YouTube Private),
nằm ngoài spec này.

## Solution

Thành viên nộp POV cho một trận đã bắt đầu, bằng lệnh `/pov` trên Discord hoặc bằng form trên web.
Mỗi lần nộp, bot đăng một tin vào kênh POV: "Mèo Béo - Thần Tướng - Hổ · GW 13/12 · trận 2", kèm nút
"Xem POV" (mở trang POV trên web) và nút "Insight".

Trang POV trên web liệt kê các trận đã bắt đầu, mới nhất ở trên, mỗi trận kèm số POV. Bấm vào một trận
thì thấy các POV nhóm theo trận 1 và trận 2, mỗi dòng "Tên - Class - Team". Mở một POV thì app ghi
một POV view; link YouTube hiện player nhúng, link khác hiện nút "Mở link". Bộ lọc "POV của tôi" đổi
danh sách thành các POV của chính mình qua mọi trận.

Tên team và class được chụp lại lúc nộp, nên đổi tên team hay đổi class sau đó không làm sai POV cũ.
Mỗi lần nộp là một POV mới, Insight đếm từ 0; POV cũ của người đó cho trận đó bị thay. Người nộp xoá
được POV của mình, Admin ẩn và hiện lại được mọi POV. Người nộp và Admin xem Insight trên cả web lẫn
Discord.

## Flows

### Nộp POV đi qua những bước nào?

```mermaid
flowchart TD
    discord["/pov trên Discord (chọn trận bằng autocomplete, dán link)"]:::new
    web["Form nộp trên trang ngày đánh"]:::new
    discord --> submit{"Còn là thành viên? Trận đã bắt đầu? Link http(s)?"}:::new
    web --> submit
    submit -->|không| reject["Báo lỗi cho người nộp, không lưu gì"]:::new
    submit -->|có| replace["Gỡ POV đang hiện cũ của người đó cho trận đó (REPLACED)"]:::new
    replace --> create["Tạo POV mới, chụp lại tên, class, team"]:::new
    create --> channel{"Đã cấu hình kênh POV và Discord nhận tin?"}:::new
    channel -->|có| post["Bot đăng tin kèm nút Xem POV và Insight"]:::new
    channel -->|không| warn["POV vẫn được lưu, người nộp được báo chưa đăng được tin"]:::new
    post --> done["Người nộp nhận: Đã nộp"]:::new
    classDef new stroke-width:3px,stroke-dasharray:4 2
```

### Thành viên đi qua các màn hình nào?

```mermaid
flowchart LR
    nav["Thanh điều hướng"] -->|bấm POV| list["/pov · danh sách ngày đánh"]:::new
    list -->|bật POV của tôi| mine["POV của tôi (có nút xoá)"]:::new
    list -->|bấm một ngày| day["Trang ngày đánh · POV theo trận và form nộp"]:::new
    day -->|bấm một POV| pov["Trang một POV · player hoặc Mở link"]:::new
    mine -->|bấm một POV| pov
    msg["Tin trong kênh POV"]:::new -->|Xem POV| pov
    msg -->|Insight, người nộp hoặc Admin| insightDc["Insight ephemeral"]:::new
    pov -->|Insight, người nộp hoặc Admin| insightWeb["Insight trên web"]:::new
    pov -->|POV đã bị thay| current["POV đang hiện của người đó"]:::new
    classDef new stroke-width:3px,stroke-dasharray:4 2
```

### Một POV đang ở trạng thái nào, và mở nó thì ra gì?

```mermaid
stateDiagram-v2
    [*] --> Visible: nộp
    Visible --> Hidden: Admin ẩn
    Hidden --> Visible: Admin hiện lại
    Visible --> Replaced: người nộp nộp lại cho trận đó
    Hidden --> Replaced: người nộp nộp lại cho trận đó
    Visible --> Deleted: người nộp xoá
    Hidden --> Deleted: người nộp xoá
    Replaced --> [*]
    Deleted --> [*]
```

Thành viên mở POV ở trạng thái `Visible` thì app ghi một POV view và trả link. Ở các trạng thái còn
lại, thành viên chỉ nhận thông báo, không có link, và app không ghi view. Trạng thái `Replaced` có
kèm nút sang POV đang hiện. Admin mở POV ở trạng thái nào cũng nhận link, và lượt mở được ghi view.

## User Stories

1. As a member, I want to run `/pov` and pick the match from a list of recent matches, so that I do not type a date or a battle id.
2. As a member, I want the `/pov` match list to show "GW 13/12 · trận 2" style labels, so that I recognise the match at a glance.
3. As a member, I want `/pov` to accept any http(s) link, so that I can use whatever host I already upload to.
4. As a member, I want a private "Đã nộp" reply after `/pov`, so that the channel is not cluttered by my confirmation.
5. As a member, I want to submit a POV from the web page of a battle day, so that I can do it without Discord.
6. As a member, I want to submit only for a match that has already started, so that POVs never point at a future match.
7. As a member, I want the bot to post my POV into the POV channel with my name, class and team, so that the guild sees a new POV arrived.
8. As a member, I want my team name and class captured when I submit, so that a later team rename or class change does not rewrite my old POV.
9. As a member who was not placed in that match's roster, I want my POV labelled "Ngoài đội hình", so that it still shows up without a fake team.
10. As a member, I want a new submission for the same match to replace my old POV, so that there is only one POV of mine per match.
11. As a member, I want a replaced POV to start its Insight from zero, so that the view count matches the link people actually see.
12. As a member opening an old Discord message whose POV was replaced, I want the page to say so and link to the current POV, so that I am not stuck on a dead entry.
13. As a member, I want a list of battle days that have started, newest first, with how many POVs each has, so that I can find a match quickly.
14. As a member, I want a battle day's POVs grouped by match 1 and match 2, each shown as "Tên - Class - Team", so that I can find a teammate's view.
15. As a member, I want a YouTube POV to play embedded, so that I do not leave the app.
16. As a member, I want a non-YouTube POV to show an "Mở link" button that opens a new tab, so that any host still works.
17. As a member, I want a "POV của tôi" filter that lists my own POVs across every battle day, newest first, so that I can find and manage mine.
18. As a member, I want to delete my own POV from the web, so that a wrong or unwanted link disappears.
19. As a member opening a Discord message whose POV I deleted, I want the page to say "POV đã bị xoá", so that nobody sees a broken entry.
20. As a member, I want to submit again after deleting, which creates a new POV counting from zero.
21. As the submitter, I want to press "Insight" on the Discord message, so that I see who viewed my POV.
22. As the submitter, I want the Insight reply visible only to me, so that the viewer list is not public.
23. As the submitter, I want an "Insight" button on my POV on the web, so that I can check it without Discord.
24. As the submitter, I want Insight to show one line per viewer with view count and last view time, newest first, so that it stays short.
25. As a member who is not the submitter or an Admin, I want a clear "no permission" answer when I press Insight, so that I know the button is not broken.
26. As an Admin, I want to see the Insight of every POV, so that I can trace who opened a POV that leaked.
27. As an Admin, I want every opening of a POV in the app logged with viewer and time, even repeated openings, so that the log is complete.
28. As an Admin, I want a viewer's name captured in the log, so that the log still reads after that member leaves.
29. As an Admin, I want to hide a POV and show it again later, so that I can take down an unsuitable POV without deleting it.
30. As an Admin, I want hidden, replaced and deleted POVs to stay visible to me with their label, so that I keep the full picture.
31. As an Admin, I want the views of a deleted or replaced POV kept, so that a submitter cannot erase who viewed it.
32. As a member, I want a hidden POV to be invisible to me, and its Discord button to say it is hidden, so that hiding is effective.
33. As an Admin, I want to choose the POV channel with `/cau-hinh-kenh`, so that I control where POV messages go.
34. As a member submitting while no POV channel is configured, I want the POV saved and a clear "chưa cấu hình kênh POV" message, so that the misconfiguration is visible and my work is not lost.
35. As a person who has left the guild, I must not be able to open the POV page or submit, even with a token that has not expired yet.
36. As a person whose Discord account is not linked to a character, I want `/pov` to tell me so, so that I know to ask an Admin.
37. As a member, I want the POV page in the navigation, so that I can find it without a link from Discord.
38. As a submitter who has left the guild, my POVs stay with the name captured at submission, so that the guild keeps the recording.

## Implementation Decisions

**Data model.** Hai bảng mới, thuộc một module backend mới `pov`.

- `Pov`: một lần nộp.
  - Gắn với `BattleSession` (khoá ngoại, xoá theo ngày đánh) và `matchIndex` (1..`matchCount` của ngày
    đó). Không gắn với `FormationMatch`, vì một ngày chưa xếp đội hình thì chưa có row `FormationMatch`.
  - `submitterId` trỏ tới `Character`, `SetNull` khi xoá thành viên. Kèm các snapshot lúc nộp:
    `submitterName`, `guildClass`, `teamNumber` và `teamName`. Hai trường team null nghĩa là "Ngoài đội
    hình".
  - `url` và `submittedAt` (từ `Clock`).
  - `removedAt` cộng `removedReason` (`REPLACED` hoặc `DELETED`) là phần xoá mềm. `hiddenAt` cộng
    `hiddenById` (id thường, không relation) là phần Admin ẩn. Ẩn và xoá là hai trục độc lập.
  - POV "đang hiện" nghĩa là `removedAt` null. Mỗi `(battleSessionId, matchIndex, submitterId)` có
    tối đa một POV đang hiện. Luật này là unique index một phần (`WHERE "removedAt" IS NULL`) viết
    tay trong migration, vì Prisma không biểu diễn được, giống `CHECK` của `ClassSurveyAnswer`.
- `PovView`: một POV view. Gồm `povId` (xoá theo POV), `viewerId` (id thường, không relation, để
  view còn khi người xem rời guild), `viewerName` (snapshot) và `viewedAt` (từ `Clock`).
- Enum `PovRemovalReason` đặt cả trong Prisma và `packages/shared/enums`, vì nó đi qua mạng tới web.

**Team snapshot.** Lúc nộp, lấy ô của người nộp trong đội hình đúng trận đó (`FormationSlot` qua
`FormationMatch` cùng `matchIndex`). Từ ô đó lấy số team bằng `parseSlotId`, rồi lấy tên team đang
hiển thị (`TeamName`, hoặc tên mặc định nếu team chưa đặt tên). Không có ô thì team null. Phần đọc
này là một hàm public mới của `team-builder`, vì `team-builder` sở hữu đội hình.

**Luật nộp (một chỗ duy nhất, `PovService.submit`, Discord và web cùng gọi).**
- Người nộp phải là một `Character` hiện có, khớp `discordId`.
- Trận phải tồn tại, `matchIndex` nằm trong 1..`matchCount`, và `dateTime` của ngày đánh đã qua.
- Link phải là URL `http` hoặc `https` hợp lệ. Schema Zod đặt trong `packages/shared`.
- Trong một transaction: đánh dấu POV đang hiện cũ (nếu có) là `REPLACED`, rồi tạo POV mới.
- Sau khi commit, đăng tin vào kênh `POV`. Chưa cấu hình kênh, hoặc Discord từ chối: POV vẫn được
  lưu, kết quả trả về báo rõ lý do, và tin Discord không được gửi lại tự động.

**Quyền.**
- Mọi endpoint POV yêu cầu người gọi còn row `Character`. `JwtAuthGuard` một mình không đủ: người đã
  rời guild vẫn qua guard với vai trò Member cho tới khi token hết hạn (`ActorLookup.current`). Phần
  kiểm tra này là một guard mới trong `common/`, đặt tên rõ là "phải là thành viên hiện tại". Endpoint
  POV không cần Capability.
- Insight: chỉ người nộp hoặc Admin. Ẩn và hiện lại: chỉ Admin. Xoá: chỉ người nộp.
- Thành viên không thấy POV đã ẩn hoặc đã bị gỡ (`removedAt` khác null). Ngoại lệ: người nộp vẫn
  thấy POV đã ẩn của chính mình trong "POV của tôi", kèm nhãn "Admin đã ẩn", và vẫn xoá được, nhưng
  không mở được link. Admin thấy mọi POV, kèm nhãn.

**API** (shape request và response đặt trong `packages/shared/schemas`).
- `GET` danh sách ngày đánh đã bắt đầu, mới nhất ở trên, kèm số POV đang hiện mà người gọi được thấy.
- `GET` POV của một ngày đánh, nhóm theo `matchIndex`. Mỗi dòng có tên, class, team, có phải của mình
  không, và các nhãn. **Không chứa link.**
- `GET` "POV của tôi": các POV đang hiện của người gọi, qua mọi ngày đánh, mới nhất ở trên, không chứa
  link.
- `POST` nộp POV (web).
- `POST` mở POV: ghi một `PovView`, rồi trả về link và cho biết link có phải YouTube không. Nếu POV
  đã ẩn hoặc đã bị gỡ, trả về trạng thái (`HIDDEN`, `DELETED`, hoặc `REPLACED` kèm id POV đang hiện)
  và không ghi view. Admin mở POV đã ẩn hoặc đã bị gỡ thì vẫn nhận link, và lượt mở đó vẫn được ghi.
  Link chỉ đi ra qua endpoint này, nên mọi lần mở trong app đều được log.
- `GET` Insight: gom `PovView` theo `viewerId`, gồm tên lần gần nhất, số lần và lần gần nhất, sắp
  theo lần gần nhất giảm dần.
- `DELETE` POV của mình (xoá mềm, `DELETED`).
- `PUT` ẩn hoặc hiện lại (Admin).

**Discord.**
- Lệnh mới `/pov` có option `tran` (STRING, `autocomplete: true`) và `link` (STRING). Giá trị của
  `tran` mã hoá `battleSessionId` và `matchIndex`. Ngoài ra không còn option nào khác cho người gọi.
- Bot hiện **chưa nhận autocomplete**: `interactionSchema` từ chối mọi type ngoài 4 type đang có. Cần
  thêm interaction type `4` (`APPLICATION_COMMAND_AUTOCOMPLETE`) vào schema, thêm một nhánh trong
  `interaction-router`, và trả về callback type `8`. Danh sách gồm tối đa 25 trận đã bắt đầu trong 2
  tuần gần nhất, mới nhất ở trên, lọc theo chữ người dùng đang gõ. Giá trị autocomplete chỉ được
  kiểm tra ở phía client, nên `execute` phải giải mã và kiểm tra lại `tran` qua `PovService.submit`.
- `/pov` trả lời ephemeral: "Đã nộp", kèm cảnh báo nếu chưa đăng được tin vào kênh.
- `/cau-hinh-kenh` thêm lựa chọn `POV` (`BotChannelPurpose`).
- Tin trong kênh POV: "Tên - Class - Team · <nhãn trận> · trận N" (hoặc "Ngoài đội hình"). Kèm link
  button "Xem POV" trỏ tới trang POV trên web, và button "Insight" có `custom_id` mới mã hoá `povId`
  (có cả encode lẫn decode trong `custom-id.ts`).
- Bấm "Insight": người không có quyền nhận câu báo không có quyền. Người có quyền nhận danh sách
  Insight, ephemeral, cắt theo giới hạn độ dài tin nhắn hiện có (`message-limits`).

**Web.** Feature mới `features/pov`, route mới `/pov` trong `config/routes.ts` và thanh điều hướng.
- `/pov`: danh sách ngày đánh, cộng nút bật bộ lọc "POV của tôi". Khi bật, mỗi dòng là
  "<nhãn trận> · trận N - Team", kèm nút xoá.
- Trang một ngày đánh: POV nhóm theo trận, cộng form nộp (chọn trận trong 1..`matchCount`, dán link).
- Trang một POV (đích của nút "Xem POV"): gọi endpoint mở POV, rồi hiện player YouTube nhúng hoặc nút
  "Mở link". Người nộp và Admin thấy nút "Insight". Admin thấy nút ẩn hoặc hiện lại. Người nộp thấy nút
  xoá.
- Nhận diện YouTube (`youtube.com/watch`, `youtu.be`, `youtube.com/shorts`) và dựng URL embed là một
  hàm thuần trong `packages/shared`, để cả API (trả `isYoutube`) lẫn web dùng chung.

**Cấu hình ngoài code** (ghi trong `docs/production.md` khi ship):
- Chạy `pnpm --filter api discord:register` để đăng ký `/pov`.
- Chạy `/cau-hinh-kenh` với lựa chọn `POV` trong kênh POV.
- Tuỳ chọn: giới hạn `/pov` chỉ chạy trong kênh POV, tại Server Settings > Integrations > Manage.
  Discord cho phép bật hoặc tắt lệnh theo kênh (permission type `CHANNEL`).

## Testing Decisions

Test hành vi nhìn thấy từ ngoài, không test chi tiết cài đặt. Đề xuất 3 seam, đều là seam đã có:

1. **`PovService` (API, Jest)**: nộp, thay, xoá, ẩn và hiện lại, mở POV (có ghi view và các trạng thái
   ẩn, xoá, thay), Insight, các danh sách, team snapshot và "Ngoài đội hình", trận chưa bắt đầu,
   `matchIndex` ngoài khoảng, link không hợp lệ, chưa cấu hình kênh. Thời gian lấy từ `Clock` giả.
   Prior art: `class-survey/__tests__/class-survey.service.spec.ts`,
   `discord-bot/__tests__/team-notice.service.spec.ts`.
2. **Discord qua `interaction-router` và file lệnh (API, Jest)**: autocomplete trả tối đa 25 lựa chọn
   đúng nhãn, `/pov` thành công và các lỗi, Insight có quyền và không có quyền, `custom_id` stale.
   Guard "thành viên hiện tại" có test riêng. Prior art: `interaction-router.spec.ts`,
   `cau-hinh-kenh.command.spec.ts`, `custom-id.spec.ts`.
3. **Web feature (Vitest, Testing Library)**: danh sách và bộ lọc "POV của tôi", form nộp, trang POV
   với YouTube, link khác, ẩn, xoá, thay, nút theo quyền. Prior art:
   `features/class-survey/__tests__/my-answer-form.test.tsx`,
   `class-outlook-screen.test.tsx`.

Hàm nhận diện YouTube trong `packages/shared` có unit test riêng.

## Out of Scope

- **Chống leak** (Drive hoặc YouTube Restricted, Google Group, lưu email Google trên `Character`):
  user chọn không làm trong lần grill 2026-12-15. Lý do: guild không dùng Drive chung.
- **Tự host video, signed URL, watermark** (Hướng 2 trong đề xuất ban đầu): user không chọn.
- **Thu hồi POV và tự ẩn sau N tuần** (có trong đề xuất ban đầu): user chọn "để yên" (2026-12-15).
  Admin ẩn POV thay cho thu hồi.
- **Chỉ nhận link Drive** (đề xuất ban đầu): user bác (2026-12-15), app nhận mọi link http(s).
- **Chặn link thô bằng Discord AutoMod**: không còn cần, vì không chống leak.
- Sửa tin Discord cũ khi POV bị thay, xoá hoặc ẩn. Tin cũ ở nguyên, và trang web báo trạng thái.
- Gộp các lượt mở liên tiếp thành một lượt xem.
- Thông báo cho người nộp khi có người xem.

## Further Notes

- Xoá một ngày đánh sẽ xoá luôn POV và log xem của ngày đó (cascade). Hành vi này giống mọi dữ liệu
  khác gắn với `BattleSession`.
- Nút "Insight" trên tin cũ của một POV đã bị thay vẫn hiện Insight của POV cũ đó, vì Admin cần đọc
  được log cũ.
- Fact Discord đã kiểm (2026-12-15): interaction type `APPLICATION_COMMAND_AUTOCOMPLETE = 4`, callback
  `APPLICATION_COMMAND_AUTOCOMPLETE_RESULT = 8`, "max of 25 choices", phải trả lời trong 3 giây. Lệnh
  bật hoặc tắt được theo kênh ("enable or disable commands for up to 100 users, roles, and channels").

## Sources

- Discord: Application Commands (Autocomplete, Permissions):
  https://docs.discord.com/developers/interactions/application-commands
- Discord: Receiving and Responding (Interaction Type, Callback Type, 3-second rule):
  https://docs.discord.com/developers/interactions/receiving-and-responding
- `docs/architecture.md` §5 (data model), §7 (where new behaviour goes).
- `apps/api/src/common/auth/actor-lookup.ts` (người đã rời guild vẫn được coi là Member).
- `apps/api/src/modules/discord-bot/interaction.schema.ts` (autocomplete chưa được nhận).

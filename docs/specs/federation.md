# Liên đoàn Mèo Mập: nhiều bang trong một app

Status: approved (2026-12-20)
Decisions after approval: docs/decisions/federation.md

## Problem Statement

App hiện phục vụ đúng một bang, "Mèo Mập Giang Hồ". Liên đoàn Mèo Mập có thêm bang thứ hai, "Mèo Mập
Lon Ton". Hai bang dùng chung một Discord server, mỗi bang có Discord role và kênh riêng. Hai bang
cần được quản lý tách bạch: lịch trận, đội hình, chiến thuật, đua mèo, POV, khảo sát và thành viên
của bang nào là của bang đó.

Hôm nay mọi thứ trong app là một bang ngầm định:

- Không có khái niệm bang. Người dùng được nhận diện chỉ qua `Character.discordId`; role ADMIN,
  MANAGER và Grants áp dụng cho toàn app.
- Dữ liệu va nhau nếu thêm bang thứ hai: id Guild War `gw-<ngày>` là một trận mỗi tuần; tên, màu,
  icon team khoá theo số team và một dòng version duy nhất, lưu một lần là xoá hết; `BotChannel` khoá
  theo mục đích; khảo sát lưu phái khoá bằng một advisory lock chung; đua mèo prefill từ event mới
  nhất của cả app.
- Mọi endpoint nhận id đọc hoặc sửa được dòng của bất kỳ ai; nút Discord điểm danh cũng vậy.
- Cron nhắc điểm danh và Team notice duyệt toàn bộ thành viên; thông báo ping một role trong env.
- Admin phải tự thêm từng thành viên mới và gõ `discordId` của họ.
- Header chỉ hiển thị đúng từ khoảng 1440px: đo ở bản local, cụm nav rộng 964px (nhãn ngắn) và 1177px
  (nhãn đầy đủ), nên cả trang cuộn ngang ở 640-1180px và logo bị ép còn 9px ở 1280px.

Admin của liên đoàn cũng không thấy được ai đã làm gì: không có dấu vết thao tác của các role quản
lý.

## Solution

- Thêm **Guild** (Bang) làm đơn vị dữ liệu. Mọi dữ liệu thuộc bang được gắn với một bang; người dùng
  chỉ thấy và chỉ sửa được dữ liệu của bang đang chọn. Toàn bộ dữ liệu hiện có thuộc về "Mèo Mập
  Giang Hồ".
- **Đăng nhập theo Discord role.** Lúc đăng nhập, app đọc role của người dùng trong server: role bang
  quyết định họ thuộc bang nào, role phái quyết định phái của họ. Lần đầu đăng nhập, người dùng qua một
  bước "Hoàn tất hồ sơ" ngắn để xác nhận tên ingame (tên Discord thường không phải tên trong game) và
  phái, rồi app tạo thành viên ở đúng bang. Có role của
  cả hai bang thì bị từ chối, kèm lời nhắc gỡ một role.
- **Role mới: Đương Gia** (Guild Leader), toàn quyền trong bang mình, tối đa 5 người mỗi bang, do
  ADMIN phong. ADMIN là role cao nhất và quản được cả hai bang.
- **ADMIN chọn bang** bằng dropdown ở logo góc trái trên; mọi màn hình, kể cả cấu hình, áp dụng cho
  bang đang chọn. Người khác chỉ thấy tên bang của mình.
- **Cấu hình Discord theo bang** (role và kênh) chọn trong app, không còn nằm trong env. Role phái cấu
  hình một lần cho cả liên đoàn.
- **Nhật ký** (`/nhat-ky`): mọi thao tác ghi của ADMIN, Đương Gia và MANAGER, trên web và Discord, kể
  cả lần bị từ chối vì thiếu quyền.
- **Header gọn lại**: ba link chính và một menu "Quản lý"; Lịch sử điểm danh thành một tab của trang
  Điểm danh.
- **Trang chủ làm lại** cho cả liên đoàn, định hướng hard PVP; bỏ khối lãnh đạo và Bảng vàng, bỏ luôn
  tính năng Featured race.

## Flows

### Đăng nhập phân giải bang và tạo thành viên thế nào?

```mermaid
flowchart TD
    cb["Discord OAuth callback"] --> rescue{"Rescue admin?"}
    rescue -->|có| ok["Phát token, vào /diem-danh"]
    rescue -->|không| member["Đọc role + nick trong server"]:::new
    member -->|không thuộc server| deny["Từ chối, /dang-nhap báo lỗi"]:::new
    member --> admin{"Thành viên có role ADMIN?"}:::new
    admin -->|có| sync["Đồng bộ phái nếu đúng 1 role phái"]:::new
    admin -->|không| count{"Số role bang (bang đã nối Discord)"}:::new
    count -->|2| deny
    count -->|"0, chưa là thành viên hoặc bang đã nối"| deny
    count -->|"0, bang của họ chưa nối"| sync
    count -->|1| exists{"Đã là thành viên?"}:::new
    exists -->|"có, khác bang"| move["Chuyển bang, gỡ ô đội hình chưa đánh, ghi nhật ký"]:::new
    move --> sync
    exists -->|"có, cùng bang"| sync
    exists -->|chưa| pending["Đăng ký chờ 15 phút"]:::new
    pending -->|"/dang-nhap/hoan-tat: xác nhận tên ingame + phái"| create["Tạo thành viên ở bang đích"]:::new
    create --> ok
    sync --> ok
    classDef new stroke-width:3px,stroke-dasharray:4 2
```

Có 2 role bang luôn bị từ chối, kể cả với thành viên đã có; ADMIN và rescue admin không bao giờ bị
role chặn.

### Mỗi request biết bang đang chọn từ đâu?

```mermaid
sequenceDiagram
    participant W as Web (Server Action)
    participant G as API guard
    participant DB as PostgreSQL
    participant S as Service
    W->>G: Bearer token + header bang đang chọn (cookie của ADMIN)
    G->>DB: đọc thành viên theo Discord ID
    DB-->>G: role, Grants, homeGuildId
    alt role ADMIN và header là slug có thật
        G->>G: guildId = header
    else ADMIN không gửi header
        G->>G: guildId = homeGuildId (rescue admin: giang-ho)
    else mọi role khác
        G->>G: guildId = homeGuildId, bỏ qua header
    end
    G->>S: actor kèm guildId
    S->>DB: truy vấn lọc theo guildId
    alt dòng theo id thuộc bang khác
        S-->>W: 404
    else
        S-->>W: dữ liệu của bang đang chọn
    end
```

### ADMIN đổi bang trên web thế nào?

```mermaid
flowchart LR
    page["Trang bất kỳ, bang A"] -->|bấm logo| menu["Dropdown chọn bang"]:::new
    menu -->|chọn bang B| cookie["Ghi cookie bang đang chọn"]:::new
    cookie --> clear["Xoá cache TanStack Query, reset store"]:::new
    clear --> refresh["Refresh route"]:::new
    refresh --> pageB["Cùng trang, dữ liệu bang B"]
    menu -->|Trang chủ| landing["/trang-chu"]
    classDef new stroke-width:3px,stroke-dasharray:4 2
```

## User Stories

### Bang và dữ liệu

1. As a Member, I want to land on my own Guild's attendance page after signing in, so that I never
   pick a Guild by hand.
2. As a Member, I want every list (battle days, members, tactics, cat races, POV, class survey) to
   show only my Guild's rows, so that the other Guild's data never mixes into mine.
3. As a Member, I want a link to another Guild's battle day, tactic, race or POV to answer "không tìm
   thấy", so that a guessed or shared id reveals nothing.
4. As a Manager of Lon Ton, I want my Guild to have its own Guild War each Saturday with the same
   deadline and match-count rule as Giang Hồ, so that both Guilds keep their own roster.
5. As a Manager, I want team names, colours and icons to belong to my Guild, so that saving mine never
   erases the other Guild's.
6. As a Manager, I want my Guild's tactics, token presets and Insignia names to be its own, so that the
   other Guild's drawings stay out of my list.
7. As a Manager, I want to open a class survey while the other Guild has one open, so that each Guild
   runs its own round.
8. As a Manager, I want a new cat race to prefill from my Guild's last event, so that I never inherit
   the other Guild's prizes.
9. As a Giang Hồ Member, I want all history from before the change to stay in Giang Hồ, so that
   nothing I recorded is lost.

### Đăng nhập theo Discord role

10. As a new player holding the Lon Ton Discord role, I want my first sign-in to create my member row
    in Lon Ton, so that no Admin has to add me by hand.
11. As a new player, I want a short "Hoàn tất hồ sơ" step where I confirm my in-game name, so that the
    guild sees the name I play under and not my Discord name.
12. As a new player, I want that step prefilled with my server nickname and, when I hold exactly one
    class role, my class, so that confirming takes one click when Discord is already right.
13. As a player holding both Guild roles, I want sign-in refused with a message telling me to remove
    one role, so that I am never placed in the wrong Guild.
14. As a player holding no Guild role, I want sign-in refused with a message saying I have no Guild
    role, so that I know what to ask for.
15. As a Member whose Guild role was changed in Discord, I want my next sign-in to move me to the new
    Guild, so that nobody has to move me in the app as well.
16. As a Member whose class role was changed in Discord, I want my next sign-in to update my class, so
    that no Admin has to edit it.
17. As an Admin, I want my own sign-in never blocked by Discord roles, so that a role mistake cannot
    lock me out.
18. As a rescue admin with no member row, I want to keep signing in as today, so that the rescue path
    still works.
19. As an Admin or Guild Leader, I want to keep editing a member's `discordId` by hand, so that I can
    link a pre-created row before its owner signs in.
20. As an Admin or Guild Leader, I want to filter members "chưa liên kết Discord", so that I can delete
    the duplicate left when a player signed in before I linked their pre-created row.
21. As an Admin, I want an existing member to keep signing in while their Guild has no Discord role
    configured yet, so that the release does not lock Giang Hồ out before I fill in the settings.
22. As an Admin, I want the members tab to say a class is synced from Discord, so that I know an edit
    there will be overwritten at the member's next sign-in.

### Role và quyền

23. As an Admin, I want to control both Guilds fully, so that I can run the whole Federation.
24. As an Admin, I want to appoint and remove Guild Leaders, so that each Guild has its own head.
25. As an Admin, I want at most 5 Guild Leaders per Guild enforced, so that the head of a Guild stays a
    small group.
26. As a Guild Leader, I want every power over my own Guild, so that I run it without asking the Admin.
27. As a Guild Leader, I want to make members Managers, grant and revoke their Capabilities and admin
    commands, and demote them, so that I build my own management team.
28. As a Guild Leader, I want to add, edit and delete members of my Guild, including their `discordId`,
    so that I keep my roster correct.
29. As an Admin, I want a Guild Leader unable to touch an Admin's row, another Guild Leader's row, or
    to appoint a Guild Leader, so that a Guild Leader cannot lock me out or take over.
30. As a Guild Leader, I want no power at all over the other Guild, so that the two Guilds stay apart.
31. As a Manager, I want my Grants to apply to my own Guild only, so that holding a Capability never
    reaches the other Guild.
32. As an Admin, I want the "last Admin" protection to keep counting Admins across the Federation, so
    that the Federation always keeps one.

### Chọn bang

33. As an Admin, I want a dropdown on the logo listing both Guilds, so that I switch the Guild I manage
    in one click.
34. As an Admin, I want every page, the settings included, to apply to the Guild I picked, so that I
    configure each Guild in the same screens.
35. As an Admin, I want my pick to survive a page reload, so that I am not thrown back to my own Guild.
36. As an Admin, I want switching to drop every cached screen and draft of the previous Guild, so that
    I never act on stale data from the other Guild.
37. As a Member, Manager or Guild Leader, I want the logo to show my Guild's name with no dropdown, so
    that the header tells me where I am.
38. As anyone on a shared device, I want signing out to clear the cached data, so that the next person
    never sees mine.

### Cấu hình Discord

39. As an Admin or Guild Leader, I want a "Bang hội" tab in the settings to pick my Guild's Discord
    role and its channels from the server's real list, so that I never type an id.
40. As an Admin, I want the eight class roles picked once for the whole Federation, so that every
    sign-in can map a class role to a class.
41. As a Member, I want announcements, line-ups, reminders and POV posts of my Guild to go to my
    Guild's channels and ping my Guild's role, so that the other Guild is not disturbed.
42. As an Admin or Guild Leader, I want an alert about a failed reminder or Team notice to land in my
    Guild's admin channel, so that the right people fix it.
43. As an Admin, I want a Guild whose role or a needed channel is missing to say so plainly, so that a
    gap in the settings never fails in silence.
44. As an Admin, I want the Discord admin commands to take an optional `bang`, so that I act on either
    Guild from the shared server.
45. As a Guild Leader or Manager, I want the Discord admin commands to act on my own Guild only, so
    that a typed option cannot reach the other Guild.
46. As a Member, I want an attendance button for the other Guild's battle day to refuse me, so that I
    cannot answer for a match that is not mine.
47. As a Member, I want the daily reminder to list only my Guild's battle days, so that I only hear
    about my matches.

### Nhật ký

48. As an Admin, I want every write by an Admin, Guild Leader or Manager recorded, on the web and in
    Discord, so that I can trace who did what.
49. As an Admin, I want each entry to show who, which Guild, when, which action, on what, and the data
    sent, so that an entry stands on its own.
50. As an Admin, I want a change to a member's role, Grants, `discordId`, Guild, class or name recorded
    with its value before and after, so that I see exactly what changed.
51. As an Admin, I want an action refused for lack of permission recorded too, so that I see attempts
    beyond someone's power.
52. As an Admin, I want an automatic Guild move at sign-in recorded, so that a role change in Discord
    leaves a trace in the app.
53. As an Admin, I want `/nhat-ky` paged and filterable by person, action, date range and Guild, so that
    I find an entry quickly.
54. As a Guild Leader, I want `/nhat-ky` showing my Guild's entries, so that I watch my Managers.
55. As a Member, I want my own attendance, leaves, Auto-attend and POV submissions left out of the log,
    so that the log only holds management actions.
56. As an Admin, I want entries older than one year removed automatically, so that the log does not
    grow forever.

### Header và trang chủ

57. As a Member on a 13-inch laptop or a tablet, I want the header to fit without scrolling sideways,
    so that the page is usable.
58. As a Member, I want the header to show Điểm danh, Chiến thuật and POV, so that what I use is one
    click away.
59. As a Manager, I want Xếp team, Đua mèo, Thiết lập and Nhật ký inside one "Quản lý" menu showing only
    the pages I may open, so that management stays out of a Member's way.
60. As a Member, I want attendance history as a "Lịch sử" tab inside the attendance page, and the old
    address to keep working, so that bookmarks do not break.
61. As a Member on a phone, I want a tab bar with Điểm danh, POV, Quản lý and Tôi, so that I reach every
    page with a thumb.
62. As a visitor, I want the public page to present the Federation and both Guilds with a hard PVP
    voice and one way to sign in, so that I know who they are.

## Implementation Decisions

### Mô hình dữ liệu

- **Bảng `Guild`**, không phải enum: cấu hình theo bang treo lên nó. Id là slug cố định (`giang-ho`,
  `lon-ton`), có tên hiển thị và Discord role id (nullable). Migration tạo sẵn hai dòng. Không có màn
  hình tạo bang.
- **Gắn `guildId` (bắt buộc)** vào: `Character`, `BattleSession`, `Tactic`, `TacticTokenPreset` (unique
  thành `(guildId, label)`), `TacticInsigniaName` (khoá `(guildId, key)`), `TeamName`, `TeamColorChoice`,
  `TeamIconChoice` (khoá `(guildId, team)`), `TeamNameVersion` (một dòng mỗi bang, khoá `guildId`,
  migration tạo dòng cho cả hai bang), `BotChannel` (khoá `(guildId, purpose)`), `ClassSurvey`,
  `CatRaceEvent`.
- **Đi theo cha, không có cột riêng**: `AttendanceRecord`, `Leave`, `AutoAttendPeriod`,
  `ClassSurveyAnswer`, `FormationMatch`, `FormationSlot`, `Pov`, `PovView`, `CatRaceParticipant`,
  `CatRacePrize`, `CatRaceEntrant`, `CatRaceRound`. Ghi vào chúng phải kiểm tra cha cùng bang (ví dụ
  điểm danh: character và battle day cùng bang).
- **Id Guild War** thành `gw-<guildId>-<YYYY-MM-DD>`; dòng hiện có đổi thành `gw-giang-ho-<ngày>`. Khoá
  ngoại đang `ON UPDATE CASCADE`. Luật deadline và luật luân phiên 2→1→2 dùng chung cho cả hai bang.
- **`BotChannel` gánh cả bốn kênh đang nằm trong env**: thêm mục đích `BANG_CHIEN`, `BAO_BAN`,
  `NGHICH_THUY_HAN`, `KHAM_ACC` bên cạnh `GENERAL_NOTI`, `ADMIN_ALERT`, `POV`. Một cơ chế cho bảy kênh.
- **Role phái**: bảng cấu hình cả liên đoàn, một dòng mỗi phái (`guildClass` → Discord role id).
- **Role mới** `GUILD_LEADER` (UI "Đương Gia") trong enum `GuildRole`, cả Prisma lẫn
  `packages/shared`.
- **Bỏ** cột `CatRaceEvent.featuredAt` (tính năng Featured race bị bỏ).
- **Bảng nhật ký** `AuditEntry`: thời điểm, người làm (Discord ID, tên, role lúc đó, id thành viên nếu
  có), `guildId` (null cho thao tác cấp liên đoàn), nguồn (`WEB` | `DISCORD` | `SIGN_IN`), hành động
  (route và method, hoặc tên lệnh hay nút), id đối tượng nếu có, dữ liệu gửi lên, giá trị trước và
  sau (chỉ với thay đổi thành viên), kết quả (`SUCCESS` | `DENIED`). Index `(guildId, at)`. Không có
  khoá ngoại tới người làm, cùng lý do với `markedByCharacterId`.
- **Đăng ký chờ hoàn tất**: dòng ngắn hạn (15 phút) giữ Discord ID, bang, tên gợi ý và phái gợi ý cho
  bước "Hoàn tất hồ sơ"; cùng kiểu với `AuthExchange`.
- Bảng mới bật RLS như các migration trước. Enum mới đồng bộ với `packages/shared/enums`.

### Migration và phát hành

- Một migration: tạo `Guild`, chèn hai dòng, thêm `guildId` nullable, backfill mọi dòng về `giang-ho`,
  rồi `SET NOT NULL`; đổi khoá các bảng cấu hình; đổi id Guild War; tạo dòng `TeamNameVersion` cho
  `lon-ton`.
- Migration không đọc được env, nên role id và kênh của Giang Hồ để trống sau migration. ADMIN điền
  trong tab "Bang hội" ngay sau khi deploy.
- **Bang chưa nối Discord** (role id null) là một trạng thái tường minh, không phải lỗi im lặng: thành
  viên đã có vẫn đăng nhập như hôm nay, nhưng không có tự tạo thành viên và không có tự chuyển bang
  vào bang đó; tab "Bang hội" và trang thiết lập hiện cảnh báo. Nhờ vậy bản phát hành không khoá Giang
  Hồ ra ngoài.
- Gửi tin vào một kênh chưa cấu hình thì báo lỗi rõ ràng tên kênh và tên bang, như `BotChannel` hôm
  nay.
- Env bỏ `DISCORD_GUILD_ROLE_ID` và bốn biến kênh; `DISCORD_GUILD_ID` (id server) chuyển vào
  `env.validation.ts` vì đăng nhập và tab cấu hình cần nó. Cập nhật `.env.example`,
  `docs/development.md` §3 và `docs/production.md` §3.
- Seed đọc thêm bang của từng dòng; so khớp theo tên chỉ trong cùng bang.

### Đăng nhập

- Scope OAuth thành `identify guilds.members.read`. Trong callback, API gọi
  `GET /users/@me/guilds/{DISCORD_GUILD_ID}/member` bằng token của người dùng, lấy `roles` và `nick`.
  Người dùng phải bấm đồng ý quyền mới một lần.
- Phân giải, theo thứ tự:
  1. Rescue admin (`DISCORD_ADMIN_IDS`): đăng nhập ADMIN như hôm nay, không xét role.
  2. Không thuộc server: từ chối.
  3. Thành viên có role ADMIN: đăng nhập, không xét role bang. Phái vẫn đồng bộ.
  4. Đếm role bang trong các bang đã nối Discord: 0 → từ chối với mã có sẵn `khong-thuoc-bang`, trừ khi thành
     viên đã có và bang của họ chưa nối Discord; 2 → từ chối (`trung-role-bang`); 1 → bang đích.
  5. Thành viên đã có ở bang khác bang đích: chuyển bang (xem dưới), ghi nhật ký nguồn `SIGN_IN`.
  6. Đúng một role phái: ghi đè phái. 0 hoặc nhiều hơn 1: giữ phái đang lưu.
  7. Chưa có thành viên: luôn tạo dòng đăng ký chờ và chuyển tới `/dang-nhap/hoan-tat`; không bao giờ
     tạo thành viên mà người dùng chưa xác nhận tên.
- Bước "Hoàn tất hồ sơ" bắt buộc với mọi người mới: ô "Tên ingame" điền sẵn từ nickname trong server
  (không có thì tên Discord), người dùng sửa hoặc xác nhận; phái điền sẵn khi có đúng một role phái,
  nếu không thì chọn từ danh sách. Gửi đi thì tạo thành viên ở bang đích, phát cặp token như đăng nhập
  thường. Tên không bao giờ được đồng bộ lại từ Discord ở các lần đăng nhập sau; chỉ phái được đồng
  bộ.
- Không ghép với thành viên tạo sẵn theo tên. Dòng tạo sẵn chưa có `discordId` vẫn ở đó để ADMIN hoặc
  Đương Gia dọn.
- **Chuyển bang**: đổi `guildId`; gỡ người đó khỏi mọi ô đội hình chưa đánh của bang cũ (cùng cơ chế
  `releaseCharacterFromSession`, có tăng `formationVersion`); dữ liệu đã có (điểm danh, POV, đua mèo)
  ở lại với cha của nó ở bang cũ; nghỉ phép và Auto-attend đi theo người. Một Đương Gia bị chuyển bang
  thành MEMBER ở bang mới; MANAGER mất Grants.
- JWT không chứa bang. Bang của người dùng đọc từ DB ở mỗi request, cùng chỗ role được đọc hôm nay,
  nên đổi bang có hiệu lực ngay.

### Bang đang chọn

- Actor của request mang `homeGuildId` (bang của thành viên; null với rescue admin) và `guildId` (bang
  đang chọn). Mọi service nhận `guildId` tường minh từ actor qua một decorator; không có Prisma
  extension tự chèn điều kiện.
- Chỉ ADMIN chọn được bang: web gửi bang đang chọn trong một header, API chỉ đọc header đó khi actor là
  ADMIN và từ chối slug không tồn tại. Người khác luôn ở `homeGuildId`. Rescue admin mặc định
  `giang-ho`.
- Web lưu lựa chọn trong một cookie; mặc định là bang của ADMIN. Đổi bang: ghi cookie, xoá cache
  TanStack Query, reset các store Zustand, refresh route.
- Đọc theo id một dòng thuộc bang khác trả 404, không phải 403, để không lộ dòng đó tồn tại.
- `/auth/me` trả thêm bang của người dùng, bang đang chọn và danh sách bang (chỉ với ADMIN).

### Role và quyền

- Thứ bậc: ADMIN (cả liên đoàn) > GUILD_LEADER (một bang) > MANAGER > MEMBER.
- `can()` trong `packages/shared`: ADMIN và GUILD_LEADER có mọi Capability; phạm vi bang do bang đang
  chọn quyết định, và GUILD_LEADER không bao giờ chọn được bang khác.
- GUILD_LEADER: đặt role MEMBER hoặc MANAGER và Grants cho thành viên bang mình; thêm, sửa, xoá thành
  viên bang mình, kể cả `discordId`; không sửa dòng của ADMIN hay GUILD_LEADER khác; không phong
  GUILD_LEADER hay ADMIN; dùng mọi lệnh Discord quản trị trong bang mình mà không cần Grants.
- Chỉ ADMIN phong hoặc bãi nhiệm GUILD_LEADER. Tối đa 5 mỗi bang, kiểm tra dưới một advisory lock theo
  bang.
- Chặn "Admin cuối cùng" vẫn đếm ADMIN trên cả liên đoàn.
- Grants của MANAGER giữ nguyên dạng; chúng chỉ có tác dụng trong bang của MANAGER.

### Discord bot

- Người gõ lệnh → thành viên → bang. Các lệnh quản trị (`/thong-bao`, `/nhac-diem-danh`,
  `/khao-sat-luu-phai`, `/cau-hinh-kenh`, `/diem-danh-ho`) có option `bang`: ADMIN bỏ trống thì là bang
  của mình; với người khác option bị bỏ qua. Chạy lại `discord:register` sau khi đổi định nghĩa lệnh.
- Nút điểm danh: battle day và character phải cùng bang với người bấm, trừ ADMIN. Các nút khác mang id
  (khảo sát, gửi lại Team notice) kiểm tra cùng bang.
- `/cau-hinh-kenh` ghi kênh cho bang đang xét, đủ bảy mục đích.
- Cron nhắc điểm danh chạy một lần, duyệt từng bang: mỗi bang nhắc thành viên của mình về battle day
  của mình, và báo lỗi vào `ADMIN_ALERT` của bang đó. Cùng lần chạy xoá nhật ký cũ hơn 365 ngày.
- Thông báo, đội hình, khảo sát ping role của bang; POV và đua mèo đăng vào kênh của bang.
- `/chao-mung` dùng các kênh của bang được chào.

### Cấu hình trong app

- Tab "Bang hội" trong `/thiet-lap` (ADMIN, và GUILD_LEADER cho bang mình): chọn role bang và bảy kênh
  từ dropdown. API lấy danh sách role và kênh của server bằng bot token; nếu không lấy được thì tab báo
  lỗi, không có ô gõ id tay.
- Khối "Role phái" (chỉ ADMIN, cấp liên đoàn): tám dropdown, một cho mỗi phái.
- Tab Thành viên: thêm ô bang (chỉ ADMIN sửa được), bộ lọc "chưa liên kết Discord", ghi chú "đồng bộ
  từ Discord" cạnh ô phái khi đã cấu hình role phái.

### Nhật ký

- Ghi ở hai chỗ duy nhất: một interceptor toàn cục của API cho mọi `POST`/`PUT`/`PATCH`/`DELETE`, và
  router của bot cho lệnh và nút. Tính năng mới tự được ghi.
- Ghi khi người làm là ADMIN, GUILD_LEADER hoặc MANAGER. Route tự phục vụ (điểm danh của mình, nghỉ
  phép của mình, Auto-attend, nộp POV của mình) được đánh dấu và chỉ ghi khi người làm tác động lên
  người khác.
- Ghi cả kết quả `DENIED` khi một người đã đăng nhập bị từ chối vì thiếu quyền (403), bất kể role.
  Không ghi lỗi validate (400) và lỗi hệ thống.
- Thay đổi thành viên ghi trước và sau cho role, Grants, `discordId`, bang, phái, tên; service thành
  viên cung cấp ảnh chụp, interceptor không tự đọc DB.
- Một lần ghi nhật ký thất bại không làm hỏng thao tác chính; nó được log ra như lỗi.
- `GET` nhật ký dùng pattern paged-list (`pageQuerySchema`, `pagedSchema`, `usePagedList`), lọc theo
  người làm, hành động, khoảng ngày và bang (bộ lọc bang chỉ ADMIN có). Capability mới không cần:
  ADMIN và GUILD_LEADER đọc được, MANAGER thì không.

### Web

- Header: logo + tên bang bên trái (dropdown chọn bang chỉ với ADMIN, kèm link "Trang chủ"); bên phải
  Điểm danh · Chiến thuật · POV · "Quản lý ▾" và avatar. "Quản lý" gồm Xếp team, Đua mèo, Thiết lập,
  Nhật ký, chỉ những mục người dùng có quyền, và ẩn hẳn khi không có mục nào. Đua mèo rời menu avatar.
- `/lich-su-diem-danh` giữ nguyên địa chỉ và hiện như tab "Lịch sử" của trang Điểm danh.
- Thanh tab điện thoại: Điểm danh · POV · Quản lý (mở danh sách từ dưới lên, chỉ các trang dùng được
  trên điện thoại) · Tôi (menu avatar).
- Tên bang trong header lấy từ bang đang chọn. Tiêu đề trang đổi hậu tố "Mèo Mập Giang Hồ" thành "Liên
  đoàn Mèo Mập".
- Đăng xuất xoá cache TanStack Query.
- Trang `/dang-nhap` hiện thông báo cho các mã lỗi:
  - `khong-thuoc-bang` (có sẵn, đổi câu): "Bạn chưa có quyền vào app: tài khoản Discord này chưa có
    role bang nào trong server Liên đoàn Mèo Mập. Liên hệ ADMIN hoặc Đương Gia để được cấp role."
  - `trung-role-bang` (mới): "Bạn đang có role của cả 2 bang. Nhờ ADMIN gỡ 1 role rồi đăng nhập lại."
  - `khong-o-server` (mới): "Tài khoản Discord này chưa vào server Liên đoàn Mèo Mập."
- Trang chủ làm lại cho liên đoàn: hero "Liên đoàn Mèo Mập", giọng hard PVP Nghịch Thuỷ Hàn, hai khối
  ngắn cho hai bang, trụ cột và các bước gia nhập, một nút đăng nhập. Không còn khối lãnh đạo, Bảng
  vàng, ảnh lãnh đạo. Nội dung chữ được viết nháp và chủ bang duyệt ở ticket trang chủ.
- Featured race bỏ hết: công tắc "Hiện ở trang chủ", nhãn ở danh sách đua mèo, endpoint công khai
  `/public/featured-races`, phần đọc ở trang chủ.

## Testing Decisions

Một test tốt kiểm hành vi nhìn thấy từ bên ngoài (HTTP status, body trả về, tin Discord được gửi, màn
hình hiện gì), không kiểm cách service gọi Prisma.

Các seam đề xuất, từ cao xuống:

1. **API qua HTTP với guard thật và service thật** (đã có: `characters-manager.http.spec.ts`), Prisma
   giả. Dùng cho: luật của Đương Gia (đổi role, giới hạn 5, không đụng ADMIN), chọn bang qua header (chỉ
   ADMIN), 404 cho id của bang khác ở các module, nhật ký được ghi cho thao tác ghi và cho 403.
2. **Hàm thuần**: phân giải bang và phái từ danh sách role (mọi nhánh ở mục Đăng nhập), id Guild War
   theo bang, chọn bang đang xem từ actor và header. Prior art: `actor-identity.spec.ts`,
   `session-schedule` tests.
3. **Service với Prisma giả** cho chỗ đã có test kiểu này: `auth.service.spec.ts` (callback, đăng ký
   chờ, chuyển bang), `team-settings.service.spec.ts` (lưu theo bang), `class-survey.service.spec.ts`,
   reminder (duyệt từng bang, alert đúng kênh).
4. **Web, Vitest**: `nav-items`, `main-nav`, `mobile-tab-bar`, `site-header-menu` cho header mới và
   dropdown chọn bang; hàm reset khi đổi bang.

**Cần quyết:** với Prisma giả, test "không rò dữ liệu giữa hai bang" chỉ kiểm được rằng service gửi
đúng điều kiện, không kiểm được rằng truy vấn thật lọc đúng. Đề xuất thêm một seam mới: một bộ test
tích hợp chạy trên Postgres thật (service container trong CI, Docker ở local), seed hai bang, rồi gọi
mọi endpoint nhận id với actor của bang này và id của bang kia, chờ 404. Đây là seam cao nhất cho rủi
ro lớn nhất của feature, nhưng thêm một job CI và hạ tầng test chưa có.

## Out of Scope

- **Khối lãnh đạo trên trang chủ**: chủ bang quyết bỏ, thêm lại sau; khi đó lấy từ DB theo bang, không
  hardcode.
- **Bảng vàng và Featured race**: chủ bang quyết bỏ cả tính năng (Q15). Có lại thì làm theo bang.
- **Trang công khai riêng cho từng bang**: trang chủ là của liên đoàn.
- **Đồng bộ ngược từ app sang Discord** (gán role Discord theo bang trong app).
- **Màn hình tạo bang mới**: hai bang được tạo bằng migration.
- **Một role "admin bang" khác Đương Gia**: Đương Gia đã là role đó.
- **Đọc lại role Discord ở mỗi request**: chỉ đọc lúc đăng nhập; đổi role có hiệu lực ở lần đăng nhập
  sau.

## Further Notes

- Các quyết định trong buổi grill, theo số câu hỏi: Q1 (đổi thành đọc role lúc đăng nhập), Q2 (ADMIN
  quản cả hai bang), Q3 (tách mọi tính năng), Q4 (cùng luật Guild War), Q5 và Q12 (role và kênh riêng,
  chỉnh trong app), Q6 và Q14-Q16 (trang chủ), Q7 và Q11 (dropdown ở logo, chỉ ADMIN), Q9 (option
  `bang`), Q18-Q22 (Đương Gia, tối đa 5), Q23-Q28 (nhật ký), Q29-Q31 (header), Q32-Q38 (đăng nhập theo
  role, ghi đè phái). Q32, Q34, Q35, Q36, Q37 theo đề xuất của agent, chưa được xác nhận riêng; sửa được khi duyệt spec này.
- Thứ tự ticket dự kiến: nền tảng bang (schema, actor, chọn bang) → cách ly từng module → Discord theo
  bang → đăng nhập theo role → Đương Gia → nhật ký → header → dropdown chọn bang → trang chủ.
- `GET /guilds/{guild.id}/roles` (bot token) dùng cho dropdown chọn role chỉ mới được kiểm tra một
  phần trong tài liệu; ticket cấu hình gọi thử nó trước khi xây màn hình.
- Glossary: thêm **Federation**, **Guild**, **Guild Leader** (Đương Gia) trong `GLOSSARY.md`.

## Sources

- Đo header: chạy app local, Playwright đo `scrollWidth` của hàng header ở 640-1440px, 2026-12-20.
- Discord, Get Current User Guild Member: "Returns a guild member object for the current user.
  Requires the `guilds.members.read` OAuth2 scope." -
  https://docs.discord.com/developers/resources/user
- Discord, Guild Member Structure: `roles` "array of role object ids", `nick?` "this user's guild
  nickname" - https://docs.discord.com/developers/resources/guild
- Discord, Role Object: `name` "role name", `position` - https://docs.discord.com/developers/topics/permissions

# Chào người mới vào server liên đoàn

Status: draft

Decisions after approval: docs/decisions/newcomer-welcome.md

Ngày: 2026-12-24. Chưa có code. Nội dung tin chào và banner **chưa chốt**, xem [Câu hỏi còn mở](#câu-hỏi-còn-mở).

Thuật ngữ theo [`GLOSSARY.md`](../../GLOSSARY.md). Spec này thêm một khái niệm, đưa vào glossary khi
làm: **Newcomer welcome** (UI: "Chào người mới") là tin bot tự đăng khi một người vừa vào Discord
server của Federation. Nó khác `/chao-mung`, lệnh gõ tay để chào một người gia nhập một Guild.

## Problem Statement

Người mới vào server Liên đoàn Mèo Mập chưa có role nào và không được ai đón. Họ không biết phải làm gì
để vào một bang. `/chao-mung` không giải quyết việc này: phải có người thấy và gõ tay, và nội dung của
lệnh nói về một bang cụ thể (bang chiến, khám acc, chat lưu phái).

## Solution

Trong khoảng một phút sau khi một người vào server, bot đăng một tin chào ngắn có ping họ vào một kênh
chung của liên đoàn. Bot không xét role hay bang. Admin chọn kênh chào trong `/thiet-lap`, và để trống
kênh nghĩa là tắt tính năng.

## User Stories

1. Là người mới, tôi muốn được ping trong một tin chào ngay sau khi vào server, để biết có người đón và biết nhìn vào đâu.
2. Là người mới chưa có role nào, tôi muốn vẫn được chào, để không phải vào bang rồi mới có người để ý.
3. Là người mới, tôi muốn tin chào nằm ở kênh tôi xem được, để ping không dẫn tới chỗ trống.
4. Là người mới, tôi muốn tin chào nói bước tiếp theo để vào một bang, để không phải tự dò (tùy câu hỏi mở 1).
5. Là người mới ở server có bật màn hình nội quy, tôi muốn được chào sau khi đồng ý nội quy, để đọc và trả lời được ngay.
6. Là người từng được bot chào rồi rời server và vào lại, tôi muốn không bị chào lần nữa, để không bị làm phiền.
7. Là Admin, tôi muốn chọn kênh chào từ dropdown, để không phải chép id kênh.
8. Là Admin, tôi muốn để trống kênh để tắt tính năng, để dừng ngay khi cần.
9. Là Admin, tôi muốn khi bật tính năng thì thành viên đang có trong server không bị ping, để không làm phiền cả server.
10. Là Admin, tôi muốn khi tắt rồi bật lại thì người vào trong lúc tắt không bị ping dồn, để việc bật lại luôn an toàn.
11. Là Admin, tôi muốn nhiều người vào cùng lúc được gộp vào một tin, để kênh không bị ngập.
12. Là Admin, tôi muốn một đợt raid chỉ tạo tối đa một tin không ping mỗi lần quét, để bot không tiếp tay spam.
13. Là Admin, tôi muốn thấy lần quét gần nhất và lỗi gần nhất trong `/thiet-lap`, để biết tính năng còn chạy hay không.
14. Là Admin, tôi muốn lỗi ghi rõ phải sửa gì (thiếu quyền ở kênh, thiếu intent), để tự sửa được.
15. Là Admin, tôi muốn bot khác vào server thì không được chào, để kênh không có tin thừa.
16. Là Đương Gia hoặc Quản lý, tôi muốn `/chao-mung` giữ nguyên, để vẫn chào người vào bang như hiện nay.

## Flows

```mermaid
flowchart TD
  Cron["Supabase Cron, mỗi phút"] -->|"GET + CRON_SECRET"| Run["Một lần quét"]
  Run --> On{"Đã chọn kênh chào?"}
  On -->|Không| Stop["Dừng"]
  On -->|Có| List["Đọc danh sách thành viên từ Discord"]
  List --> Pick["Giữ người vào sau lúc bật,<br/>không phải bot, đã qua nội quy"]
  Pick --> Claim["Ghi vào bảng đã chào,<br/>chỉ giữ người ghi mới"]
  Claim --> Count{"Bao nhiêu người mới?"}
  Count -->|"0"| Status["Lưu trạng thái lần quét"]
  Count -->|"1-10"| Ping["Một tin, ping từng người"]
  Count -->|"trên 10"| Quiet["Một tin, chỉ ghi số người"]
  Ping --> Status
  Quiet --> Status
  List -->|"Discord lỗi"| Status
  Ping -->|"4xx"| Release["Xóa id vừa ghi,<br/>lần sau thử lại"]
  Quiet -->|"4xx"| Release
  Release --> Status
```

## Implementation Decisions

### Cách biết có người mới: quét, không dùng gateway

- API chạy trên Vercel Function nên không giữ được kết nối gateway. Webhook Events của Discord không có
  sự kiện thành viên vào server [1]. Vì vậy bot đọc danh sách thành viên theo lịch và lọc theo `joined_at`.
- Endpoint đọc danh sách trả tối đa 1000 người mỗi trang và cần `GUILD_MEMBERS` Privileged Intent [2].
  Đọc tiếp bằng `after` cho tới khi hết trang.
- Độ trễ khoảng một phút đã được chủ app chấp nhận ngày 2026-12-24.

### Lịch chạy: Supabase Cron

- `pg_cron` chạy mỗi phút và gọi một endpoint `GET` mới bằng `pg_net`. Endpoint nằm sau
  `CronSecretGuard`, dùng lại `CRON_SECRET`.
- Cron của Vercel gói Hobby chỉ chạy một lần mỗi ngày [3], còn Vercel Schedules chạy 15 phút một lần và đang
  Beta [4]. Cả hai không đạt độ trễ đã chốt.
- **Đây là ngoại lệ của quy ước hiện tại**: `docs/architecture.md` §7 nói việc theo lịch là một mục
  `crons` trong `vercel.json`, và `docs/production.md` §5 nói Supabase chỉ là Postgres. PR làm tính năng
  phải sửa cả hai chỗ, cùng những nơi đang nói theo quy ước đó: `.claude/rules/api/module.md` (luật được
  nạp khi sửa module), sơ đồ và câu "The one scheduled job" trong `docs/architecture.md`, dòng
  `CRON_SECRET` trong `docs/development.md` và `docs/production.md`.
- `CronSecretGuard` chuyển sang `common/guards/`, vì chú thích của nó hẹn chuyển khi có endpoint cron thứ hai.
- Job được tạo tay trên database production, không nằm trong Prisma migration, vì Postgres local không có
  hai extension này. Câu lệnh tạo và gỡ job được ghi trong `docs/production.md`.
- `CRON_SECRET` lưu trong Supabase Vault, câu lệnh của job đọc từ đó và không chứa giá trị thật [8]. Từ đó secret
  nằm ở cả Vercel lẫn Vault, nên khi đổi phải đổi hai nơi.
- `pg_net` mặc định hủy request sau 2000 ms [5]. Đặt thời hạn dài hơn để chịu được cold start.
- `cron.job_run_details` không tự dọn [6], nên cần thêm một job xóa lịch sử cũ.

### Ai được chào

- Người có `joined_at` từ lúc bật tính năng trở đi, không phải bot, không còn `pending`, và chưa có trong
  bảng đã chào. Không đọc role, không đọc hồ sơ Character.
- "Lúc bật" được ghi lại mỗi khi kênh chào chuyển từ trống sang có giá trị. Đổi từ kênh này sang kênh khác
  không đổi mốc đó. Nhờ mốc này, bật tính năng không ping thành viên cũ.
- Người còn `pending` được bỏ qua và không ghi vào bảng. Lần quét sau khi họ đồng ý nội quy sẽ chào họ.
- Mỗi Discord id được chào nhiều nhất một lần, kể cả khi rời và vào lại (đề xuất, câu hỏi mở 5).
- Nếu lịch bị gián đoạn, lần quét đầu tiên sau đó chào những người đã vào trong lúc gián đoạn. Nếu
  số người dồn lại vượt giới hạn ping thì không ai được ping, dù không phải raid (câu hỏi mở 6).

### Không chào trùng

- Hai lần quét có thể chồng nhau. Mỗi lần quét ghi id vào bảng đã chào **trước khi** gửi tin và chỉ chào
  những id chính nó vừa ghi được. Khóa chính của bảng quyết định lần nào thắng.
- Discord từ chối bằng mã 4xx (gồm 429) thì xóa các id vừa ghi để lần sau thử lại. Mã 5xx, timeout hoặc mất
  mạng là không rõ kết quả, vì tin có thể đã đăng, nên giữ nguyên: thà sót một lời chào còn hơn ping hai lần.

### Trạng thái lần quét

- Mỗi lần quét khi tính năng đang bật đều cập nhật "lần quét gần nhất", kể cả khi lỗi.
- Lỗi được lưu kèm thời điểm xảy ra. Lần quét thành công sau đó không xóa lỗi, để lỗi thoáng qua vẫn đọc được;
  Admin so hai mốc giờ là biết lỗi đã qua hay chưa. Lưu lại cấu hình kênh thì xóa lỗi.

### Tin chào

- Mỗi lần quét đăng nhiều nhất một tin. Từ 1 đến 10 người mới: ping từng người. Trên 10 người: một tin không
  ping ai, và tất cả được tính là đã chào. Con số 10 là đề xuất (câu hỏi mở 6).
- Mention nằm trong `content`, và `allowed_mentions` chỉ liệt kê đúng id của người được chào [9].
- Phần soạn tin là một hàm thuần: nhận danh sách người mới, trả về payload. Phần quét không biết tin trông
  ra sao, nên đổi chữ hay thêm banner không đụng tới phần quét. Client Discord hiện có đã gửi được cả
  tin chữ lẫn tin kèm file.

### Dữ liệu và API

- Một bảng cấu hình cấp Federation, đúng một dòng: kênh chào (null là tắt), lúc bật, lần quét gần nhất, lỗi
  gần nhất và thời điểm lỗi. Không dùng `BotChannel`, vì bảng đó khóa theo Guild.
- Một bảng đã chào: Discord id (khóa chính) và thời điểm chào.
- Cả hai bảng bật Row Level Security trong migration tạo ra chúng.
- Module `guilds` sở hữu cấu hình, giống role phái. Module `discord-bot` sở hữu lần quét, phần
  soạn tin và bảng đã chào. Lần quét đọc và ghi dòng cấu hình qua `GuildsService`.
- Việc đọc danh sách thành viên theo trang thêm vào `DiscordServerClient` của `guilds`, nơi đang đọc role và
  kênh của server, và lộ ra ngoài qua `GuildsService`.
- Một cặp `GET`/`PUT` cấp liên đoàn, chỉ Admin. `GET` trả kênh, lần quét và lỗi gần nhất. `PUT` chỉ nhận
  kênh và được ghi nhật ký cấp liên đoàn như role phái. Schema nằm trong `packages/shared`.
- Giờ hiện tại lấy qua `Clock`.

### Giao diện

- Khối "Chào người mới" trong tab "Bang hội" của `/thiet-lap`, cạnh khối "Role phái", chỉ Admin thấy.
- Gồm dropdown kênh (chỉ kênh text và announcement), lần quét gần nhất và lỗi gần nhất nếu có.
- Lỗi hiện ở đây thay vì gửi vào kênh "Cảnh báo admin", vì kênh đó thuộc về từng Guild.

## Testing Decisions

- Test tốt chỉ kiểm hành vi nhìn từ ngoài: với danh sách thành viên và trạng thái đã lưu này, tin nào được
  đăng và ai được ping. Không kiểm thứ tự gọi hàm nội bộ.
- Điểm test chính là service của lần quét, với client Discord, Prisma và `Clock` giả. Các ca bắt buộc: chưa
  chọn kênh, thành viên cũ khi vừa bật, tắt rồi bật lại, bot, `pending` rồi hết `pending`, vào lại, hai lần
  quét chồng nhau, 10 và 11 người, hơn 1000 thành viên, Discord trả 4xx, 5xx, timeout,
  lỗi khi đọc danh sách, lỗi cũ còn giữ sau một lần quét thành công.
- Hàm soạn tin test riêng: nội dung và `allowed_mentions`.
- Cấu hình test ở service và controller của `guilds`; giao diện test ở panel của tab "Bang hội".
- Mẫu có sẵn: test của attendance reminder (service, controller, cron guard), của role phái (service,
  controller) và của panel "Bang hội".
- Kiểm tay trước khi bật thật: một acc phụ không có role vào server và nhận được ping.

## Out of Scope

- Tin chào đầy đủ khi một người được gán role bang: chủ app chọn làm lời chào khi vào server trước.
- Sửa nội dung tin trên web, DM cho người mới, tin tạm biệt, tự gán role: đề xuất để ngoài bản đầu.
- Ảnh chào vẽ riêng cho từng người. Banner chung của liên đoàn thì vẫn đang mở, xem dưới.
- Thay đổi `/chao-mung`.

## Câu hỏi còn mở

Cần trả lời trước khi chuyển sang `approved`.

| # | Câu hỏi | Đề xuất |
|---|---|---|
| 1 | Tin chào viết gì? | Bản nháp bên dưới, chưa chốt |
| 2 | Có kèm banner của liên đoàn không, dùng hình nào? | Có, một hình cố định đóng gói cùng API và gửi kèm tin. Tin trên 10 người thì không kèm |
| 3 | Kênh nào người chưa có role xem được? | Một kênh `@everyone` xem được. Admin chọn khi bật |
| 4 | Có tắt tin báo người mới sẵn có của Discord không? | Tắt, để không có hai lời chào |
| 5 | Người rời server rồi vào lại có được chào lần nữa không? | Không |
| 6 | Trên bao nhiêu người mới trong một lần quét thì ngừng ping? | 10. Đổi lại, khi lịch gián đoạn lâu và dồn hơn 10 người thì họ cũng không được ping |

Bản nháp nội dung:

> Chào mừng @người-mới đến với Liên đoàn Mèo Mập!
> Ông muốn vào bang nào thì nhắn ADMIN hoặc Đương Gia để được cấp role nhé.

## Phải kiểm trước khi viết code

1. **Bật được `pg_cron` và `pg_net` trên project production.** Tài liệu Supabase không nói gói Free có được
   dùng hay không. Nếu không bật được, chọn lại lịch chạy.
2. **Bật `GUILD_MEMBERS` Privileged Intent** trong Developer Portal, cho cả ứng dụng test và production.
3. **Danh sách thành viên có trả `pending` không.** Tài liệu chỉ nói về trường này trong sự kiện gateway [2].
   Gọi thử với một acc đang ở màn hình nội quy. Nếu server không bật màn hình nội quy thì bỏ qua mục này.
4. **Hạn mức Vercel Hobby.** Mỗi phút một lần là khoảng 43.200 lần gọi trong 30 ngày, trên hạn mức 1.000.000
   lần gọi, 4 giờ CPU và 360 GB-giờ bộ nhớ mỗi tháng [7]. Các hạn mức này dùng chung với cả app và chưa đo.
   Đo CPU và thời gian chạy của một lần quét trước khi bật; nếu tốn quá thì giãn lịch, và việc giãn cần chủ app đồng ý vì làm tăng độ trễ.

## Sources

Đọc ngày 2026-12-24.

1. Discord, Webhook Events: https://docs.discord.com/developers/events/webhook-events - danh sách sự kiện không có thành viên vào server.
2. Discord, Guild resource: https://docs.discord.com/developers/resources/guild - "This endpoint requires the `GUILD_MEMBERS` Privileged Intent."; `limit` "max number of members to return (1-1000)"; "In `GUILD_` events, `pending` will always be included as true or false."
3. Vercel, Cron Jobs: https://vercel.com/docs/cron-jobs/usage-and-pricing - Hobby: "once per day".
4. Vercel, Schedules limits: https://vercel.com/docs/schedules/limits - Hobby: "Every 15 minutes".
5. Supabase, pg_net: https://supabase.com/docs/guides/database/extensions/pg_net - `timeout_milliseconds int default 2000`.
6. Supabase, Cron quickstart: https://supabase.com/docs/guides/cron/quickstart - bản ghi `cron.job_run_details` "are not cleaned up automatically".
7. Vercel, Hobby plan: https://vercel.com/docs/plans/hobby - "Function Invocations | First 1,000,000", "Active CPU | 4 CPU-hrs", "Provisioned Memory | 360 GB-hrs".
8. Supabase, Vault cùng pg_cron: https://supabase.com/docs/guides/functions/schedule-functions - ví dụ đọc secret từ `vault.decrypted_secrets` trong `cron.schedule`.
9. Discord, Message resource: https://docs.discord.com/developers/resources/message - `allowed_mentions.users`: "Array of user ids to mention, max 100".

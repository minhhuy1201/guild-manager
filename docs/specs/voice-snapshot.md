# `/voice-snapshot`: lấy tên người trong voice để quay thưởng

Status: approved (chủ app yêu cầu làm ngay, 2026-12-24)

Decisions after approval: docs/decisions/voice-snapshot.md

## Problem Statement

Người tổ chức quay thưởng phải gõ tay tên từng người đang ngồi trong voice channel vào trang vòng quay. Trong
phòng còn có nhiều người không thuộc bang.

## Solution

Gõ `/voice-snapshot` trong khung chat của voice channel. Bot trả riêng cho người gõ một khối chữ, mỗi tên một
dòng, chỉ gồm người mang role bang. Tổng số người nằm ngoài khối để không lẫn vào khi copy.

## User Stories

1. Là người tổ chức, tôi muốn có danh sách mỗi tên một dòng, để dán thẳng vào trang vòng quay.
2. Là người tổ chức, tôi muốn chỉ thấy người mang role bang tôi, để người ngoài bang không trúng thưởng.
3. Là người tổ chức, tôi muốn bot không có trong danh sách.
4. Là người tổ chức, tôi muốn biết tổng số người, để đối chiếu nhanh.
5. Là người tổ chức, tôi muốn danh sách dài vẫn đủ tên, để không ai bị sót.
6. Là người gõ nhầm chỗ hoặc gặp phòng trống, tôi muốn bot nói rõ phải gõ ở đâu.

## Implementation Decisions

- **Chỉ có tên.** Bản yêu cầu đầu có user ID và file `.txt`; chủ app rút lại còn danh sách tên. Danh sách quá
  2000 ký tự chuyển sang embed (4096 ký tự). Dài hơn nữa thì ghi số người chưa hiện.
- **Role bang là role của bang người gõ lệnh**, theo quyết định "A command runs in the caller's Guild" trong
  `docs/decisions/federation.md`. Lệnh không có option `bang`.
- **Mọi thành viên đã liên kết đều dùng được.** Người gõ được trong khung chat của phòng thì vốn đã thấy ai đang
  ngồi trong đó.
- **Mở gateway một lần rồi ngắt.** REST chỉ đọc voice của từng người [1]. Sự kiện `GUILD_CREATE` chứa sẵn mọi
  voice state và thành viên trong voice [2], không cần privileged intent. Đo với server thật ngày 2026-12-24:
  khoảng 2,3 giây, nên lệnh dùng deferred reply và dừng sau 10 giây nếu Discord im lặng.
- **Gộp theo user id.** Trên server thật, Discord gửi mỗi người trong voice hai lần trong `members`.
- **Chừa lại 50 lượt kết nối mỗi ngày.** Discord cho 1000 lượt và reset bot token nếu vượt [3]. Dưới 50 lượt
  thì lệnh từ chối.
- Không lưu gì vào database.

## Testing Decisions

- Test lệnh qua `execute` với client giả: nội dung tin, phòng trống, danh sách dài, bang chưa chọn role, người
  chưa liên kết.
- Test client với WebSocket giả: đúng phòng, đúng role, bỏ bot, bị từ chối, im lặng, hết lượt.

## Out of Scope

- Tham số giờ để theo dõi tới một mốc rồi chốt: chủ app bỏ ngày 2026-12-24. Vercel Hobby chỉ cho một function
  chạy tối đa 5 phút, nên cần thêm lịch chạy và chỗ lưu.
- Chọn bang khác bằng option, lưu lịch sử, tự quay thưởng.

## Sources

Đọc ngày 2026-12-24.

1. https://docs.discord.com/developers/resources/voice - "Returns the specified user's voice state in the guild."
2. https://docs.discord.com/developers/events/gateway-events - "members and presences returned in this event will only contain your bot and users in voice channels."
3. https://docs.discord.com/developers/events/gateway - "Clients are limited to 1000 `IDENTIFY` calls to the websocket in a 24-hour period."; vượt quá: "the bot token will be reset".

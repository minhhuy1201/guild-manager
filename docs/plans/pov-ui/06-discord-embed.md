# 06: Tin POV và Insight trên Discord dạng embed

Spec: [`docs/specs/pov.md`](../../specs/pov.md). Decision log: [`docs/decisions/pov.md`](../../decisions/pov.md), entry 2026-12-16 (entry mới nhất thắng spec). Rule bot: `.claude/rules/api/discord.md`. Giới hạn độ dài: cách các tin hiện có dùng `message-limits`.

**What to build:** Tin bot đăng vào kênh POV dễ lướt giữa chat. Thay vì một dòng "Tên - Class - Team · GW 13/12 · trận 2", tin là một embed: tiêu đề là tên người nộp, các trường Class, Team và Trận (nhãn trận đầy đủ), màu cạnh khác nhau cho Bang Chiến và Scrim. Hai nút "Xem POV" và "Insight" giữ nguyên. Bấm Insight nhận một embed riêng tư liệt kê người xem, mỗi dòng gồm tên, số lần và lần gần nhất, người xem gần nhất ở trên.

**Blocked by:** None (can start immediately)

**Model:** sonnet - đổi payload tin Discord và các test của nó

**Status:** done

- [x] Kiểu payload tin của bot hỗ trợ embed (nếu chưa có), theo cách các tin khác của bot đang dựng payload.
- [x] Tin POV là embed; tên người nộp không ping ai (giữ `allowed_mentions` rỗng). POV ngoài đội hình ghi "Ngoài đội hình" ở trường Team.
- [x] Màu cạnh: Bang Chiến một màu, Scrim một màu khác, đặt tên hằng số, không dùng số trần.
- [x] Trả lời Insight là embed riêng tư; danh sách dài vẫn bị cắt trong giới hạn của Discord, kèm dòng "... và N người xem khác". Không có ai xem thì câu "Chưa có ai xem POV này.".
- [x] Nút cũ và custom id giữ nguyên, nên tin đã đăng trước đó vẫn bấm được.
- [x] Test hàm dựng tin và hàm dựng Insight cập nhật: trường, màu theo loại buổi, cắt độ dài, rỗng. `pnpm --filter api test`, typecheck và lint xanh.

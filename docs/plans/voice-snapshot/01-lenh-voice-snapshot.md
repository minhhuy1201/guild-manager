# 01: Lệnh `/voice-snapshot`

Spec: [`docs/specs/voice-snapshot.md`](../../specs/voice-snapshot.md)

Status: done · Blocked by: không · Model: làm trực tiếp trong phiên chính

Một ticket duy nhất, vì đọc voice và lệnh không dùng được khi tách rời.

- [x] Đọc voice channel qua một kết nối gateway ngắn, lọc theo phòng và role, bỏ bot
- [x] Lệnh trả mỗi tên một dòng, chỉ người gõ thấy
- [x] Phòng trống, bang chưa chọn role, chưa liên kết, Discord lỗi đều có câu trả lời riêng
- [x] Test, README
- [ ] Sau khi deploy: chạy `pnpm --filter api discord:register`

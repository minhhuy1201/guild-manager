# 02: Viết lại bit intent của voice gateway

**What to build:** Sonar báo `typescript:S7767` ở `voice-gateway.ts`: đề nghị thay `<< 0` bằng `Math.trunc`. Đây là báo nhầm, vì `1 << 0` là bit cờ `GUILDS` của Discord, không phải phép cắt phần thập phân. Thay phép dịch bit bằng hằng số nhị phân có tên, giá trị gửi cho Discord giữ nguyên là 129.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Giá trị `intents` gửi đi vẫn là 129, có test chốt
- [x] Không còn `<< 0` để Sonar báo lại

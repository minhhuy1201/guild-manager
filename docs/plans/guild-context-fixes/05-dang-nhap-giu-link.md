# 05: Đăng nhập xong về đúng link, không dùng lại bang của người trước

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/guild-context-fixes.md`](../../decisions/guild-context-fixes.md), [`docs/decisions/federation.md`](../../decisions/federation.md)

**What to build:** Ba lỗi ở vòng đăng nhập. (a) `loginUrl` trong proxy chỉ nhớ đường dẫn, nên mở `/thiet-lap?tab=guild` lúc chưa đăng nhập thì sau đó mất tab. (b) Đổi mã đăng nhập thất bại (`/dang-nhap/discord`) thì trang đăng nhập mất luôn đích đến, thử lại rơi về trang mặc định. (c) Cookie `active_guild` còn lại khi phiên hết hạn mà không bấm đăng xuất, nên Admin khác đăng nhập trên cùng trình duyệt mở ra bang của Admin trước. Sau ticket này, hai trường hợp đầu giữ nguyên đích, và mỗi lần đăng nhập mới bắt đầu không có bang đã chọn. Làm mới token trong proxy không phải đăng nhập mới, nên giữ bang đang chọn.

**Blocked by:** None (can start immediately)

**Model:** sonnet - đổi hành vi của luồng đăng nhập

**Status:** done

- [x] Chưa đăng nhập mở link có phần sau dấu `?`: đăng nhập xong về đúng link đầy đủ
- [x] Đích đến vẫn đi qua `safeRedirect`; địa chỉ ngoài trang vẫn bị chặn
- [x] Đổi mã thất bại: trang đăng nhập còn giữ đích, thử lại thành công thì về đúng đích
- [x] Đăng nhập mới (cả đường đăng ký) xoá `active_guild`; làm mới token thì không
- [x] Test cho từng trường hợp

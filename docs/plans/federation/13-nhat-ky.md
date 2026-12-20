# 13: Nhật ký

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** Mọi thao tác ghi của ADMIN, Đương Gia và MANAGER trên web và Discord, mọi lần bị từ chối vì thiếu quyền, và mọi lần tự chuyển Guild lúc đăng nhập đều có một dòng nhật ký. ADMIN xem cả hai Guild, Đương Gia xem Guild mình ở `/nhat-ky`.

**Blocked by:** 09, 10, 11, 12

**Model:** sonnet - new `AuditEntry` table with no existing data depending on it

**Status:** done

**Retried:** 1 (rate limit 429) agent-ae723dec223b9b637

- [x] Bảng `AuditEntry` theo spec; `AuditService` là writer duy nhất và không làm hỏng thao tác chính khi ghi thất bại
- [x] Interceptor toàn cục ghi thao tác ghi thành công của role cao; route tự phục vụ chỉ ghi khi tác động lên người khác
- [x] `AllExceptionsFilter` ghi `DENIED` cho 403 của người đã đăng nhập
- [x] Đổi member ghi trước và sau cho role, Grants, `discordId`, Guild, phái, tên; chuyển Guild lúc đăng nhập ghi nguồn `SIGN_IN`
- [x] Bot ghi lệnh quản trị và nút của role cao
- [x] Trang `/nhat-ky` theo pattern paged-list, lọc người làm, hành động, khoảng ngày, Guild (bộ lọc Guild chỉ ADMIN); mục "Nhật ký" trong menu "Quản lý"
- [x] Cron nhắc điểm danh xoá dòng cũ hơn 365 ngày
- [x] Test, typecheck, lint xanh

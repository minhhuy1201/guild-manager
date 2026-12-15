# 01: Guard "thành viên hiện tại"

Spec: [`docs/specs/pov.md`](../../specs/pov.md). Sketch (hợp đồng): [`architecture.md`](architecture.md). Decision log: [`docs/decisions/pov.md`](../../decisions/pov.md) (entry mới nhất thắng spec). Thuật ngữ: [`GLOSSARY.md`](../../../GLOSSARY.md) mục POV.

**What to build:** Một endpoint gắn guard mới trả 403 cho người không còn row `Character` (đã rời guild, hoặc rescue admin không có row), dù access token còn hạn. Handler đọc được người gọi qua `@CurrentMember()` dưới dạng `{ memberId, role }`. Hiện `JwtAuthGuard` để người đã rời guild qua với vai trò Member (`ActorLookup.current`), đây là lỗ hổng mà mọi endpoint POV cần bịt.

**Blocked by:** None (can start immediately)

**Model:** sonnet - đổi interface `CurrentActor` dùng chung trong `common/`

**Status:** done

- [x] `CurrentActor` có thêm `memberId: string | null`, do `ActorLookupService` trả về từ row `Character` nó đã đọc (không thêm query).
- [x] `MemberGuard` chạy sau `JwtAuthGuard`, trả 403 kèm câu tiếng Việt rõ nghĩa khi `memberId` null.
- [x] Decorator `@CurrentMember()` trả `{ memberId, role }` và export từ `common`.
- [x] Test: người còn row qua, người đã rời guild bị 403, rescue admin không row bị 403, các test hiện có của `JwtAuthGuard` và `ActorLookupService` vẫn xanh.
- [x] `pnpm --filter api test`, `typecheck`, `lint` xanh.

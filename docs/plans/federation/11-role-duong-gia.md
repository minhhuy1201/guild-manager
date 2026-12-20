# 11: Role Đương Gia

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** ADMIN phong tối đa 5 Đương Gia mỗi Guild. Đương Gia có mọi quyền trong Guild mình: đổi role MEMBER/MANAGER và Grants, thêm, sửa, xoá member kể cả `discordId`, vào tab "Bang hội" của Guild mình, dùng mọi lệnh Discord quản trị trong Guild mình. Đương Gia không động được dòng của ADMIN hay Đương Gia khác và không phong Đương Gia.

**Blocked by:** 01

**Model:** opus - adds `GUILD_LEADER` to the `GuildRole` enum, a wire format shared by API, web and the database

**Status:** done

- [x] `GUILD_LEADER` trong Prisma enum và `packages/shared`; `can()` và `canRunCommand()` trả true
- [x] Luật ghi member (pure) với test cho mọi cặp role người làm, role đích, role mới
- [x] Tối đa 5 Đương Gia mỗi Guild, kiểm dưới advisory lock theo Guild; câu từ chối tiếng Việt
- [x] Chặn "ADMIN cuối cùng" vẫn đếm cả Liên đoàn
- [x] Tab Thành viên cho chọn role Đương Gia (chỉ ADMIN); nhãn "Đương Gia" ở mọi chỗ hiện role
- [x] Test, typecheck, lint xanh

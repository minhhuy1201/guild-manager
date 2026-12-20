# 01: Nền tảng bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** Một Guild là một dòng dữ liệu; mỗi Member thuộc đúng một Guild; mỗi request biết Guild đang chọn. ADMIN chọn Guild qua header, mọi role khác luôn ở Guild của mình. Tab Thành viên chỉ thấy và tạo thành viên của Guild đang chọn.

**Blocked by:** None (can start immediately)

**Model:** opus - migrates `Character` (new required `guildId`, backfill every existing row to `giang-ho`) and adds the `Guild` table

**Status:** done

- [x] Bảng `Guild` (id slug, tên, Discord role id nullable) với hai dòng `giang-ho`, `lon-ton` tạo bằng migration; RLS bật như các bảng khác
- [x] `Character.guildId` bắt buộc; mọi dòng hiện có thuộc `giang-ho` sau migration
- [x] `CurrentActor` có `homeGuildId`; `resolveActiveGuild` (pure) theo đúng luật trong sketch, có test cho ADMIN có/không header, header lạ, role khác gửi header, rescue admin
- [x] `@CurrentGuild()` có mặt trên request; `GUILD_HEADER` và `guildIdSchema` trong `packages/shared`
- [x] `/auth/me` trả bang của người dùng, bang đang chọn, và danh sách bang (chỉ ADMIN)
- [x] Endpoint thành viên: danh sách lọc theo Guild đang chọn; tạo mới vào Guild đang chọn; sửa/xoá dòng của Guild khác trả 404; ô bang chỉ ADMIN sửa được
- [x] Seed đọc bang của từng dòng; so khớp theo tên chỉ trong cùng Guild; `seed-data-example.json` cập nhật
- [x] `docs/architecture.md` §5 cập nhật cho `Guild` và `Character.guildId`
- [x] Test, typecheck, lint của api, web, shared đều xanh

# 01: Capability POV và CurrentMember mang Grant

Spec: [`docs/specs/pov-view-grant.md`](../../specs/pov-view-grant.md) · Sketch: [`architecture.md`](architecture.md) · Decision log: [`docs/decisions/pov-view-grant.md`](../../decisions/pov-view-grant.md) (tạo khi có quyết định đầu tiên)

**What to build:** Admin mở form một Manager và thấy ô tick "POV" cạnh các Capability khác; tick rồi lưu thì Grant được lưu như mọi Grant khác. Phía API, người gọi ở các route POV mang theo Capability của request, để ticket sau hỏi `can(member, Capability.POV)`. Chưa đổi hành vi POV nào.

**Blocked by:** None (can start immediately)

**Model:** opus - migration Prisma thêm giá trị vào enum `Capability` mà dữ liệu Grant đang dùng

**Status:** done

- [x] Enum `Capability` ở `packages/shared` có `POV`, nhãn "POV", doc theo sketch §3
- [x] Enum `Capability` ở Prisma có `POV`; migration tạo bằng `prisma:migrate` và được commit; theo `.claude/rules/prisma.md` (enum sync)
- [x] `CurrentMember` có `capabilities` đọc từ `RequestActor` của request; test dựng `CurrentMember` bằng tay được cập nhật
- [x] Test hiện có của form thành viên hoặc checklist Grant vẫn xanh; ô "POV" hiện trong checklist
- [x] Typecheck và test của `@guild/shared`, `api`, `web` xanh

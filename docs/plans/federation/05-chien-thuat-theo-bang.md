# 05: Chiến thuật theo bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** Chiến thuật, token preset và tên Insignia thuộc từng Guild.

**Blocked by:** 01, 02

**Model:** opus - migrates `Tactic`, `TacticTokenPreset` (unique `(guildId, label)`) and `TacticInsigniaName` (key `(guildId, key)`)

**Status:** done

- [x] Ba bảng có `guildId`, dữ liệu cũ thuộc `giang-ho`
- [x] Danh sách, tạo, sửa, xoá, lưu stage đều theo Guild; id của Guild khác trả 404
- [x] Trùng nhãn preset chỉ tính trong cùng Guild
- [x] Suite Postgres thêm case cho tactics
- [x] Test, typecheck, lint xanh

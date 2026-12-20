# 04: Xếp team theo bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** Tên, màu, icon team và khoá lạc quan của chúng thuộc từng Guild: lưu của Guild này không xoá và không làm cũ version của Guild kia. Đội hình chỉ đặt được member của cùng Guild.

**Blocked by:** 03

**Model:** opus - migrates the primary keys of `TeamName`, `TeamColorChoice`, `TeamIconChoice` to `(guildId, team)` and `TeamNameVersion` to one row per Guild

**Status:** done

- [x] Khoá mới cho ba bảng team; `TeamNameVersion` một dòng mỗi Guild, migration tạo cho cả hai Guild
- [x] Lưu team settings chỉ thay dòng của Guild đang chọn
- [x] Lưu đội hình từ chối member của Guild khác; gỡ member khỏi ô (`releaseCharacterFromSession`) vẫn đúng
- [x] Thông báo đội hình và Team notice chỉ duyệt member của Guild
- [x] Suite Postgres thêm case cho formations và team settings
- [x] Test, typecheck, lint xanh

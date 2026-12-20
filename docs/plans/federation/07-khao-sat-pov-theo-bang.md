# 07: Khảo sát lưu phái và POV theo bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** Mỗi Guild mở khảo sát lưu phái riêng (khoá "một khảo sát mở" theo Guild). POV chỉ thấy battle day và POV của Guild mình.

**Blocked by:** 03

**Model:** opus - adds `ClassSurvey.guildId` with backfill

**Status:** done

**Retried:** 1 (rate limit 429) agent-aed925e054bf01718

- [x] `ClassSurvey.guildId`; advisory lock theo Guild; kết quả khảo sát chỉ liệt kê member của Guild
- [x] POV: danh sách ngày, POV theo ngày, mở, ẩn, xoá theo id đều theo Guild (qua battle day); id của Guild khác trả 404
- [x] Suite Postgres thêm case cho class survey và POV
- [x] Test, typecheck, lint xanh

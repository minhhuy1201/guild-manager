# 06: Đua mèo theo bang và bỏ Featured race

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** Event đua mèo thuộc từng Guild; prefill lấy từ event gần nhất của Guild mình. Tính năng Featured race bị bỏ hoàn toàn.

**Blocked by:** 01, 02

**Model:** opus - adds `CatRaceEvent.guildId` and drops the `featuredAt` column

**Status:** done

- [x] `CatRaceEvent.guildId` bắt buộc; dữ liệu cũ thuộc `giang-ho`; cột `featuredAt` bị drop
- [x] Mọi route `cat-race/:id*` theo Guild; id của Guild khác trả 404; participant chỉ là member của Guild
- [x] Bỏ công tắc "Hiện ở trang chủ", nhãn Bảng vàng ở danh sách, endpoint công khai featured races, phần đọc và các component Bảng vàng ở trang chủ
- [x] Suite Postgres thêm case cho cat race
- [x] Test, typecheck, lint xanh

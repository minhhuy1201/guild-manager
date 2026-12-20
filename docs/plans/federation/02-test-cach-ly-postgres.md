# 02: Bộ test cách ly trên Postgres thật

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** Một suite test tích hợp chạy trên PostgreSQL thật (service container trong CI, Docker database ở local) seed hai Guild và chứng minh không endpoint nào nhận id trả dữ liệu của Guild kia. Các ticket sau thêm case vào suite này.

**Blocked by:** 01

**Model:** sonnet - new test infrastructure and a CI job, no migration of existing data

**Status:** done

- [x] Suite chạy bằng một lệnh pnpm riêng của api, áp migration lên một database test riêng, không bao giờ chạm `apps/api/.env` hay production
- [x] Một job CI mới chạy suite với Postgres service container; job lọc theo path giống các job api khác
- [x] Case đầu tiên: endpoint thành viên (đọc, sửa, xoá) với actor Guild A và id Guild B trả 404
- [x] Hướng dẫn chạy local trong `docs/development.md`
- [x] Suite xanh ở local và trong CI

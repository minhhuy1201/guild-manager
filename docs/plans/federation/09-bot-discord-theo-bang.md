# 09: Bot Discord theo bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md) · Rollout: [`rollout.md`](rollout.md)

**What to build:** Lệnh và nút Discord hành động trong Guild của người dùng. ADMIN chọn Guild bằng option `bang`. Cron nhắc điểm danh chạy cho từng Guild và báo lỗi về kênh admin alert của Guild đó.

**Blocked by:** 03, 07, 08

**Model:** sonnet - bot behaviour change, no migration

**Status:** done

- [x] `ActorResolver` trả Guild của người gõ; option `bang` chỉ có tác dụng với ADMIN; mặc định là Guild của ADMIN
- [x] Option `bang` có trên `/thong-bao`, `/nhac-diem-danh`, `/khao-sat-luu-phai`, `/cau-hinh-kenh`, `/diem-danh-ho`
- [x] Nút điểm danh từ chối khi battle day hoặc character khác Guild người bấm, trừ ADMIN; nút khảo sát và gửi lại Team notice kiểm tra cùng Guild
- [x] Cron nhắc điểm danh duyệt từng Guild, mỗi Guild nhắc member của mình về battle day của mình, alert về `ADMIN_ALERT` của Guild
- [x] `docs/production.md` ghi việc chạy lại `discord:register` sau deploy
- [x] Test, typecheck, lint xanh

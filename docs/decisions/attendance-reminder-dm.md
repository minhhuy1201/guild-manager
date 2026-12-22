# Decision log: attendance-reminder-dm

## 2026-12-23 - Remind in the Bang chiến channel again, not by DM

- **Decided by:** user
- **Decision:** The 09:00 cron and `/nhac-diem-danh` post the Attendance reminder in each Guild's "Bang chiến" channel and ping everyone who has not answered. No reminder DM is sent, and there is no DM fallback.
- **Reason:** The user wants the whole guild to see who has not answered.
- **Changes:** Replaces the delivery decisions of `docs/specs/attendance-reminder-dm.md`, including user stories 1, 7 and 8 (private message, no mass ping, no names shown to others). The new behaviour is in `docs/specs/attendance-reminder-channel.md`.

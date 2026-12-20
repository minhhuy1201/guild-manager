# 19: Việc chuyển bang hiện ở nhật ký của cả hai bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/federation.md`](../../decisions/federation.md) · Sketch: [`architecture.md`](architecture.md)

**What to build:** Đương Gia chỉ thấy nhật ký của bang mình. Hôm nay việc chuyển bang lúc đăng nhập chỉ có một dòng mang bang đích, còn việc ADMIN chuyển bang trên tab Thành viên chỉ có dòng của request mang bang đang chọn (bang nguồn). Vì vậy một bên không thấy, dù việc chuyển bang gỡ member khỏi các ô đội hình chưa đánh của bang cũ. Sau ticket này, mỗi lần chuyển bang, dù lúc đăng nhập (`SIGN_IN`) hay do ADMIN làm trên web, đều có dòng nhật ký thấy được ở cả bang nguồn và bang đích, cùng nội dung trước và sau.

**Blocked by:** None (can start immediately)

**Model:** sonnet - ghi thêm dòng nhật ký, không đổi schema `AuditEntry`

**Status:** done

- [x] Chuyển bang lúc đăng nhập: Đương Gia bang nguồn và Đương Gia bang đích đều thấy việc chuyển bang trong `/nhat-ky` của bang mình
- [x] ADMIN chuyển bang trên tab Thành viên: cả hai Đương Gia đều thấy, và không sinh thêm dòng trùng ở bang đã có dòng của request
- [x] Ghi qua `AuditService` (writer duy nhất); ghi thất bại không làm hỏng việc chuyển bang
- [x] ADMIN xem cả liên đoàn không thấy hai dòng gây hiểu nhầm là hai lần chuyển: hai dòng cùng một lần chuyển nhận ra được là một sự kiện (cùng thời điểm, cùng trước/sau, ghi rõ bang nguồn và bang đích)
- [x] Suite Postgres thêm case: Đương Gia bang A và Đương Gia bang B đều đọc được việc chuyển bang từ A sang B, ở cả hai nguồn `SIGN_IN` và web
- [x] Test, typecheck, lint xanh

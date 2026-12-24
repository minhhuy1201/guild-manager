# 09: Nhật ký điểm danh hộ bằng nút ghi đúng bang

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/guild-context-fixes.md`](../../decisions/guild-context-fixes.md), [`docs/decisions/federation.md`](../../decisions/federation.md)

**What to build:** Admin có bang nhà Giang Hồ chạy `/diem-danh-ho` cho một thành viên Lon Ton rồi bấm Có/Không: điểm danh đúng, nhưng dòng nhật ký nằm ở Giang Hồ, nên Đương Gia của Lon Ton không thấy. Hàm xử lý nút trong `attendance-board.ts` đã tính sẵn bang đang thao tác (`actingGuildOf`) nhưng hai lần gọi `botEntry` vẫn truyền bang nhà. Làm theo mẫu có sẵn ở `interaction-router.ts`, chỗ nút gửi lại Team notice: truyền `{ ...resolved, guildId }`.

**Blocked by:** None (can start immediately)

**Model:** haiku - một file và test của nó, theo mẫu gửi lại Team notice trong `interaction-router.ts`

**Status:** done

- [x] Admin điểm danh hộ người bang khác bằng nút: dòng `SUCCESS` nằm ở bang của người được điểm danh
- [x] Bị từ chối vì thiếu quyền: dòng `DENIED` cũng ghi bang đang thao tác
- [x] Điểm danh hộ trong cùng bang: không đổi
- [x] Test cho hai trường hợp đầu

# 02: Ô đội hình chứa được Khách (API)

Spec: [`docs/specs/scrim-guests.md`](../../specs/scrim-guests.md) · Phác thảo:
[`00-design-sketch.md`](00-design-sketch.md) · Nhật ký quyết định: `docs/decisions/scrim-guests.md`

**What to build:** API lưu và đọc đội hình scrim có Khách. Trên wire, occupant Khách là
`guest:<guestId>`; occupant Member giữ nguyên characterId. Đội hình bang chiến có Khách bị từ chối.
Xoá một Khách làm trống mọi ô Khách đó đứng, kể cả ngày đã đánh, và giữ ghi chú của ô. Team notice bỏ
qua Khách.

**Blocked by:** 01 (Danh sách Khách của bang)

**Model:** opus - thêm cột `FormationSlot.guestId` với check constraint viết tay và đổi ý nghĩa wire
format `slots`.

**Status:** done

- [x] `packages/shared` có `GUEST_OCCUPANT_PREFIX`, `guestOccupantId`, `occupantOf` trả union có tag
      `member | guest`; unit test cả hai chiều và chuỗi `guest:` rỗng.
- [x] `FormationSlot` thêm `guestId` nullable, FK tới `Guest` `onDelete: SetNull`, có index; migration có
      CHECK viết tay cấm một ô có cả `characterId` và `guestId`.
- [x] Codec ô đội hình encode/decode qua `occupantOf`; nhánh theo tag kết thúc bằng `assertNever`;
      `decodeMatch(encodeMatch(x))` vẫn bằng `x` khi có Khách.
- [x] Lưu ngày bang chiến có bất kỳ occupant Khách: 400 tiếng Việt, không ghi gì, version không đổi.
- [x] Lưu ngày scrim: giữ ô khi occupant là Member hoặc Khách của Guild đang hoạt động; Khách lạ hoặc
      của Guild khác bị bỏ lặng lẽ như Member vừa bị xoá.
- [x] Xoá Khách (endpoint của ticket 01) xoá các ô không ghi chú của Khách trong cùng transaction; ô
      có ghi chú còn lại thành trống; không tăng `formationVersion`.
- [x] Team notice bỏ occupant Khách trước khi tra roster: Khách không vào nhóm "Chưa có Discord ID" hay
      "không điểm danh"; unit test `placementsOf`.
- [x] Integration test phủ: lưu và đọc scrim có Khách, từ chối bang chiến, Khách lạ bị bỏ, xoá Khách
      giữ ghi chú.
- [x] Data API grants kiểm theo `docs/production.md` §5.
- [x] Typecheck, lint, test của `api` và `@guild/shared` xanh.

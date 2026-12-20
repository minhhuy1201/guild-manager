# 03: Kéo Khách vào đội hình scrim (web)

Spec: [`docs/specs/scrim-guests.md`](../../specs/scrim-guests.md) · Phác thảo:
[`00-design-sketch.md`](00-design-sketch.md) · Nhật ký quyết định: `docs/decisions/scrim-guests.md`

**What to build:** trên ngày scrim, mọi Khách của Guild nằm trong pool cạnh Member điểm danh "Có",
kéo thả vào ô như Member và lưu bằng nút Lưu. Thẻ Khách có nhãn "Khách", cả trên lưới và trong ảnh
thông báo đội hình. Sao chép hoặc điền sẵn sang ngày bang chiến làm trống ô Khách.

**Blocked by:** 01 (Danh sách Khách của bang), 02 (Ô đội hình chứa được Khách)

**Model:** sonnet - logic web mới, không đổi schema hay wire format.

**Status:** done

- [x] `PoolCandidate` có `isGuest`; Khách thành ứng viên với id `guestOccupantId(guest.id)`.
- [x] Ngày scrim: id đủ điều kiện = Member điểm danh "Có" + mọi Khách; ngày bang chiến: chỉ Member.
      Pool, đếm lưu phái, đánh dấu vắng, sao chép và điền sẵn đều dùng tập id này.
- [x] Khách không bao giờ bị đánh dấu "Đã báo nghỉ trận này"; Khách đã đứng trong trận đang xem hiện
      là đã xếp; Khách xếp được ở cả trận 1 và trận 2 của cùng ngày.
- [x] Bảng tra occupant gộp Member và Khách thay cho bảng tra chỉ có Member khi render ô, overlay kéo
      thả và ảnh thông báo; thẻ hiện tên, lưu phái và nhãn "Khách".
- [x] Sao chép/điền sẵn từ scrim sang scrim giữ Khách và vị trí; sang bang chiến làm trống ô Khách và
      cộng vào số người bị bỏ; ghi chú giữ nguyên.
- [x] Sửa hoặc xoá Khách làm mới cả danh sách Khách và đội hình đang hiển thị.
- [x] Unit test Vitest cho pool, đếm lưu phái, copy-match, prefill có Khách; test component cho thẻ
      Khách trên lưới.
- [x] Typecheck, lint, test của `web` xanh.

# 01: Danh sách Khách của bang (thêm, sửa, xoá)

Spec: [`docs/specs/scrim-guests.md`](../../specs/scrim-guests.md) · Phác thảo:
[`00-design-sketch.md`](00-design-sketch.md) · Nhật ký quyết định: `docs/decisions/scrim-guests.md`

**What to build:** người xếp đội (Capability TEAM_BUILDER) mở team builder ở một ngày scrim và thấy
mục "Khách" trong pool. Họ thêm Khách bằng tên và lưu phái, bấm thẻ Khách để sửa hoặc xoá. Mọi thao
tác lưu ngay, không chờ nút Lưu đội hình, và không đụng bản nháp đội hình. Danh sách thuộc Guild đang
hoạt động và giữ qua mọi ngày scrim. Ngày bang chiến không có mục "Khách". Ticket này chưa cho kéo
Khách vào ô (ticket 03).

**Blocked by:** None (can start immediately)

**Model:** opus - thêm bảng `Guest` bằng migration Prisma.

**Status:** done

- [x] Bảng `Guest` (Guild Restrict, tên, khoá tên chuẩn hoá trim + chữ thường, `GuildClass`, thời
      điểm tạo/sửa), unique `(guildId, khoá tên)`; migration tạo bằng `prisma:migrate` và được commit.
- [x] Schema request/response và hằng số `GUEST_NAME_MAX_LENGTH = 50`, `GUESTS_PER_GUILD_MAX = 50`
      nằm trong `packages/shared`; API dùng chúng làm DTO, web dùng làm kiểu.
- [x] `GET/POST/PATCH/DELETE /team-builder/guests[/:id]` dưới cùng guard TEAM_BUILDER như controller
      team-builder; mọi truy vấn lọc theo Guild đang hoạt động; id của Guild khác trả 404.
- [x] Trùng tên (không phân biệt hoa thường, sau trim) trả 409; tạo Khách thứ 51 trả 409; thông báo
      lỗi tiếng Việt.
- [x] Integration test API phủ: CRUD, trùng tên, trần 50, Guild khác 404, người không có
      TEAM_BUILDER bị chặn.
- [x] Web: mục "Khách" với "+ Thêm khách", form tên + lưu phái, sửa và xoá (có xác nhận); lỗi API hiện
      nguyên văn; ẩn khi ngày đang mở là bang chiến. Test component phủ thêm, sửa, xoá, ẩn ở bang chiến.
- [x] Data API grants kiểm theo `docs/production.md` §5.
- [x] Typecheck, lint, test của `api`, `web`, `@guild/shared` xanh.

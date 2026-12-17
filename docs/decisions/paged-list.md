# Decision log: danh sách phân trang

Spec: [`docs/specs/paged-list.md`](../specs/paged-list.md). Mỗi quyết định sau khi spec được duyệt là một entry mới bên dưới; entry mới nhất thắng.

## 2026-12-17 - Chấp nhận khoảng vỡ ngắn khi deploy, không expand-contract

- **Decided by:** user
- **Decision:** `/povs/days` và `/povs/mine` đổi thẳng từ mảng sang trang trong cùng endpoint. Không giữ endpoint cũ song song.
- **Reason:** API và web deploy riêng, nên trong vài phút web cũ gọi API mới thì danh sách POV lỗi; guild nhỏ, chỉ màn danh sách bị ảnh hưởng, F5 là hết. Expand-contract thêm một ticket và code tạm không đáng.
- **Changes:** Không đổi dòng nào của spec; ghi lại để reviewer không coi là thiếu sót.

# 01: Nâng các gói gián tiếp đang có lỗ hổng

**What to build:** Đóng các cảnh báo đang mở cho `ws` và `semver` (Dependabot và Trivy), và `minimatch` (chỉ Dependabot). Các bản dính lỗi đều là gói gián tiếp, nên nâng mức sàn trong `overrides` của `pnpm-workspace.yaml` rồi sinh lại lockfile. Riêng `ws` thì gỡ hẳn: nó là peer tùy chọn, chỉ `@vercel/functions/websocket` dùng, mà API chỉ import `waitUntil` và `attachDatabasePool` từ gói gốc.

| Gói | Bản dính lỗi | Xử lý | Cảnh báo | Ai kéo vào |
|---|---|---|---|---|
| `ws` | 8.21.3 | gỡ khỏi lockfile | [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr), high | peer tùy chọn của `@vercel/functions` |
| `semver` 7 | 7.8.5 | sàn `^7.8.6` | [GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6), medium | `jsonwebtoken` (runtime của API), Jest, ts-jest |
| `semver` 6 | 6.3.1 | sàn `^6.3.2` | GHSA-rfgr-cjwv-66j6, medium | Babel, plugin ESLint |
| `minimatch` 11 | 11.0.9 | sàn `^11.0.10` | [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w), low | ESLint, `@nestjs/cli`, `glob`, `test-exclude` và công cụ khác |

Kèm theo: bỏ override `sharp`. Next 16.5.3 đã tự yêu cầu `^0.35.6`, còn override cũ đang giữ nó ở 0.35.5.

**Ngoài phạm vi:** `mysql2` (GHSA-f763-mv98-7rv9) do PR #300 của Dependabot xử lý.

**Blocked by:** PR #299, vì cùng sửa `pnpm-lock.yaml`

**Status:** done

- [x] Lockfile không còn bản nào nằm trong khoảng dính lỗi của bốn dòng trên
- [x] API vẫn load được `@vercel/functions` khi không có `ws`
- [x] Lockfile qua chính sách tuổi gói của pnpm, không thêm ngoại lệ
- [x] Lint, typecheck, test và build của api, web và ci-triage đều đạt

# Tổng quan: các màn hiện có dễ đọc hơn

**Trạng thái:** draft, chờ người dùng duyệt cách chia ticket.

**Mục tiêu:** các màn hiện có dễ đọc hơn và bớt thao tác. Không thêm trang, API, migration hay dependency.

Ý tưởng đến từ đợt so web mình với [shadcnuikit.com](https://shadcnuikit.com/dashboard). File này đóng vai spec: mỗi
ticket đọc file này rồi đọc file của mình.

## Quyết định chung

- **Chỉ mượn ý tưởng.** Không chạy lệnh cài và không chép code của shadcnuikit. Repo này public, còn
  [license của họ](https://shadcnuikit.com/docs/license-and-access) cấm "publishing premium items in public
  repositories". Phần lớn component free của họ dùng `@ui-sdk/*`, trong khi mình chỉ dùng Base UI.
- Dùng lại component trong `components/ui` và `components/shared`. Luật ở `.claude/rules/web/` là bắt buộc.
- Chữ trên màn hình là tiếng Việt, dùng " - " chứ không dùng gạch dài. Vùng chạm trên điện thoại từ 44px.

## Tất cả ticket vào một PR

Nhánh `feat/ui-readability`. Chín ticket không chặn nhau, làm song song được.

| Ticket | Model | File được sửa (dưới `apps/web/`) |
|---|---|---|
| 01 | sonnet | `features/audit/components/{audit-screen,audit-entry-row,audit-entry-details}.tsx`, file mới trong `features/audit/lib/`, `features/audit/__tests__/audit-screen.test.tsx` và test mới cho `lib/` |
| 02 | sonnet | `features/audit/components/audit-filters.tsx`, một component mới cạnh nó, test mới `features/audit/__tests__/audit-day-range.test.tsx` |
| 03 | sonnet | `features/attendance/components/{attendance-filters,attendance-grid}.tsx`, `features/attendance/__tests__/{attendance-filters,attendance-screen}.test.tsx` |
| 04 | sonnet | `features/auth/components/registration-form.tsx` và test của nó |
| 05 | sonnet | `features/team-builder/components/team-builder-screen.tsx`, một component mới cạnh nó, test mới của component đó |
| 06 | sonnet | `features/attendance/components/leave-panel.tsx`, `features/attendance/__tests__/leave-panel.test.tsx` |
| 07 | haiku | `features/attendance/components/attendance-history-scope.tsx`, `features/attendance/__tests__/attendance-history-filters.test.tsx` |
| 08 | sonnet | Component mới trong `components/shared/` và test của nó, `features/cat-race/components/{create-race-prizes-step,prize-form-dialog}.tsx`, test trong `features/cat-race/components/__tests__/`, `.claude/rules/web/components.md` (từ gốc repo) |
| 09 | haiku | `features/team-builder/components/manual-announcement-panel.tsx` và test của nó |

## Luật khi chạy song song

Mọi implementer dùng chung một working tree.

- **Chỉ sửa file trong hàng của mình.** Cần sửa file khác thì dừng và báo lại phiên chính.
- **Không chạy `git stash`, `git checkout`, `git restore`, `git switch`, `git add` hay `git commit`.** Phiên chính lo git.
- **Không chạy `pnpm --filter web test`.** Script `pretest` của nó build lại `packages/shared/dist`, nhiều người chạy
  cùng lúc sẽ ghi đè lên nhau. Chạy thẳng: `pnpm --filter web exec vitest run <file test>`.
- Lint chỉ file của mình: `pnpm --filter web exec eslint <file>`.
- `pnpm --filter web typecheck` soi cả app. Lỗi ở file của ticket khác là việc dở dang của họ: ghi vào báo cáo, không sửa.

Phiên chính:

1. Trước khi giao: chạy `pnpm --filter @guild/shared build` một lần.
2. Giao tối đa ba hoặc bốn ticket mỗi lượt để máy không quá tải.
3. Sau ticket cuối: đọc diff từng ticket, chạy full test, lint, typecheck và production build một lần, mở app xem
   `/nhat-ky`, `/diem-danh`, `/lich-su-diem-danh`, `/dua-meo` ở 360px và desktop, cả hai theme.

## Không làm trong PR này

- Trang hồ sơ từng thành viên: tính năng mới, cần thêm API.
- Lọc nhật ký theo kết quả "Bị từ chối": cần đổi `packages/shared` và API.
- Hai gợi ý cho `/luu-phai`: trang đang cố ý ẩn.
- Sidebar, thẻ KPI, donut, chuông thông báo, command palette, lịch tháng.

## Nguồn

- <https://shadcnuikit.com/docs/license-and-access>
- <https://shadcnuikit.com/blocks/dashboard-ui/timeline> (ticket 01)
- <https://shadcnuikit.com/examples/date-picker/use-cases> (ticket 02)
- <https://shadcnuikit.com/blocks/dashboard-ui/tables> (ticket 03)
- <https://shadcnuikit.com/dashboard/pages/onboarding-flow> (ticket 04)
- <https://shadcnuikit.com/dashboard/pages/empty-states/01> (ticket 05)
- <https://shadcnuikit.com/dashboard/affiliate/conversions> (ticket 07)
- <https://shadcnuikit.com/docs/components/number-input> (ticket 08)

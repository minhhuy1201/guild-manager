# 02: Lưu số team trên POV để tô màu team

Spec: [`docs/specs/pov.md`](../../specs/pov.md). Decision log: [`docs/decisions/pov.md`](../../decisions/pov.md), entry 2026-12-16 (entry mới nhất thắng spec). Migration: `.claude/rules/prisma.md`. Màu team: `apps/web/lib/team-color.ts` (`resolveTeamColor`, `TEAM_COLOR_STYLES`) và cách màn tactics đọc màu đã chọn (`useTeamColors`).

**What to build:** Mỗi POV hiện team của người nộp bằng một chip mang màu của team đó, giống màu team ở màn xếp đội. Server chỉ biết màu Manager đã chọn; màu mặc định theo số team do web giữ, nên POV lưu số team lúc nộp (cạnh tên team đã lưu) và web tự tính màu. POV ngoài đội hình không có số team và hiện chip "Ngoài đội hình" tone trung tính.

**Blocked by:** None (can start immediately)

**Model:** opus - migration thêm cột vào bảng `Pov`

**Status:** done

- [x] Bảng `Pov` có cột `teamNumber` nullable, tạo bằng `prisma:migrate` trên DB local và commit migration. Không chạy migration lên production bằng tay.
- [x] Lúc nộp, `teamNumber` lấy từ `teamOf` cùng lúc với `teamName`; null khi người nộp không có ô trong đội hình. Hai field luôn cùng null hoặc cùng có giá trị.
- [x] `PovRow` trong `@guild/shared` có `teamNumber: number | null`; mọi chỗ API trả `PovRow` điền field này. Test service cập nhật.
- [x] Web có một component chip team dùng chung trong feature POV: tên team, chấm màu theo `resolveTeamColor` với màu đã chọn đọc từ API (dùng lại đường đọc màu team đang có; nếu rule data-flow cấm import chéo feature thì đưa hook đọc màu ra chỗ dùng chung, không viết lại lần hai). Chưa tải xong màu thì dùng màu mặc định, không chặn màn bằng spinner.
- [x] Chip này thay cho phần tên team dạng chữ ở các danh sách POV hiện có.
- [x] Test: migration chạy sạch trên DB local, service ghi `teamNumber`, chip hiện đúng màu cho team có màu chọn, team mặc định và POV ngoài đội hình. `pnpm --filter api test`, `pnpm --filter web test`, typecheck và lint xanh.

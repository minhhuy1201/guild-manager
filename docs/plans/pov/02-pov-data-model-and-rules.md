# 02: Data model và luật POV phía API

Spec: [`docs/specs/pov.md`](../../specs/pov.md). Sketch (hợp đồng): [`architecture.md`](architecture.md). Decision log: [`docs/decisions/pov.md`](../../decisions/pov.md) (entry mới nhất thắng spec). Thuật ngữ: [`GLOSSARY.md`](../../../GLOSSARY.md) mục POV.

**What to build:** Lưu được POV và POV view, và có toàn bộ luật POV trong `PovService` (module mới `pov`): nộp (kèm thay POV cũ), các danh sách, mở POV (ghi view hoặc trả trạng thái). Chưa có controller hay Discord, ticket này kiểm bằng test của service. Phần ẩn, xoá, Insight và "POV của tôi" thuộc ticket sau, nhưng schema phải có sẵn cột cho chúng.

**Blocked by:** 01

**Model:** opus - migration bảng mới cùng unique index một phần viết tay mà Prisma không biểu diễn được

**Status:** done

- [x] Prisma: `Pov` và `PovView` cùng enum `PovRemovalReason` đúng như mục Data model của spec. Migration tạo bằng `prisma:migrate` có unique index một phần trên `(battleSessionId, matchIndex, submitterId) WHERE "removedAt" IS NULL`, viết tay như `CHECK` của `ClassSurveyAnswer`. Enum có trong `packages/shared/enums`. Đã kiểm Data API grants theo `docs/production.md` §5.
- [x] `packages/shared`: `pov.schema.ts` theo sketch §3 (submit, day summary, day detail, row, open result, insight, submit outcome). Có `youtubeEmbedUrl(url)` cho `youtube.com/watch`, `youtu.be`, `youtube.com/shorts`, link khác trả null, có unit test.
- [x] `TeamBuilderService.teamOf(sessionId, matchIndex, characterId)` export qua `team-builder.public.ts`. Tên team lấy theo `TeamName`, nếu không có thì dùng `numberedTeamLabel`. Không có ô trả null. Có test.
- [x] `PovService.submit`: kiểm người nộp còn là thành viên, ngày đánh tồn tại, `matchIndex` trong 1..`matchCount`, `dateTime` đã qua (theo `Clock`). Trong một transaction: POV đang hiện cũ được đánh `REPLACED`, rồi tạo POV mới với snapshot tên, class và team.
- [x] `listDays`, `listDay` (nhóm theo trận, không có link, có `label` và `isMine`), `recentMatches(query)` (tối đa 25 trận đã bắt đầu trong 2 tuần, mới nhất ở trên, nhãn kiểu "GW 13/12 · trận 2", dùng lại hàm format nhãn ngày đánh nếu đã có).
- [x] `open`: POV đang hiện thì ghi một `PovView` (snapshot tên người xem) và trả link cùng `embedUrl`. POV `HIDDEN`, `DELETED`, `REPLACED` (kèm `currentPovId`) với thành viên thì không ghi view. Admin mở POV ở mọi trạng thái đều nhận link, và lượt mở được ghi view.
- [x] Test service đủ các nhánh trên (prior art: `class-survey.service.spec.ts`). `pnpm --filter api test`, `typecheck`, `lint` xanh. `pnpm --filter @guild/shared` test xanh.

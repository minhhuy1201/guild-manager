# 05: Lệnh `/pov` có autocomplete

Spec: [`docs/specs/pov.md`](../../specs/pov.md). Sketch (hợp đồng): [`architecture.md`](architecture.md). Decision log: [`docs/decisions/pov.md`](../../decisions/pov.md) (entry mới nhất thắng spec). Thuật ngữ: [`GLOSSARY.md`](../../../GLOSSARY.md) mục POV.

**What to build:** Thành viên gõ `/pov`. Option `tran` gợi ý tối đa 25 trận đã bắt đầu trong 2 tuần gần nhất (nhãn "GW 13/12 · trận 2"), lọc theo chữ đang gõ. Option `link` nhận link. Bot nộp qua `PovAnnouncerService.submitAndPost` và trả lời ephemeral: "Đã nộp", hoặc "Đã nộp, nhưng chưa đăng được tin: <lý do>", hoặc câu lỗi (chưa liên kết Discord, trận không hợp lệ, link không hợp lệ).

**Blocked by:** 03

**Model:** sonnet - bot hiện chưa nhận autocomplete, phải thêm interaction type mới vào schema và router

**Status:** done

- [x] `interactionSchema` nhận type `4` (`APPLICATION_COMMAND_AUTOCOMPLETE`). `interaction-router` có nhánh mới gọi `command.autocomplete` và trả callback type `8` với tối đa 25 choices. Cập nhật comment trong `interaction.schema.ts` đang nói bot không khai báo autocomplete.
- [x] `SlashCommand` có `autocomplete?` không bắt buộc. `SlashCommandOption` có `autocomplete?: boolean`. `CommandDeps` có `povs` và `povAnnouncer`.
- [x] Lệnh `pov.command.ts` gồm definition, execute và autocomplete, cộng một dòng trong `commands/index.ts`. Giá trị `tran` mã hoá `sessionId` và `matchIndex`. `execute` giải mã và kiểm lại, vì Discord chỉ kiểm phía client.
- [x] Test: autocomplete (lọc, giới hạn 25), execute thành công, `posted: false`, giá trị `tran` không giải mã được, người chưa liên kết. Prior art: `interaction-router.spec.ts`, `diem-danh.command.spec.ts`.
- [x] `pnpm --filter api test`, `typecheck`, `lint` xanh.

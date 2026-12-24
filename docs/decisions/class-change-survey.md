# Decision log - class-change-survey

## 2026-12-24 - Take /khao-sat-luu-phai off the bot for now

- **Decided by:** user (chủ app)
- **Decision:** `/khao-sat-luu-phai` is commented out of `apps/api/src/modules/discord-bot/commands/index.ts`, so the bot neither registers nor answers it. The command file, its tests, the `KHAO_SAT_LUU_PHAI` Grant, the API and the buttons on survey messages already posted stay. To bring it back, restore the two lines and run `pnpm --filter api discord:register`.
- **Reason:** the guild will not use the class survey again for a long time.
- **Changes:** `docs/specs/2026-10-31-class-change-survey.md`, the "Tạm ẩn" note that keeps the Discord command, and the section describing the command.

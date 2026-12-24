-- `/cau-hinh-kenh` is gone, so its Grant goes too. A Member holding it keeps every other Grant.
-- Prisma generates only the type swap below, not this data step: without it the cast fails on the
-- first row still holding the value.
BEGIN;
UPDATE "Character"
SET "grantedCommands" = array_remove("grantedCommands", 'CAU_HINH_KENH')
WHERE 'CAU_HINH_KENH' = ANY ("grantedCommands");

-- AlterEnum
CREATE TYPE "GrantableCommand_new" AS ENUM ('DIEM_DANH_HO', 'CHAO_MUNG', 'THONG_BAO', 'NHAC_DIEM_DANH', 'KHAO_SAT_LUU_PHAI');
ALTER TABLE "Character" ALTER COLUMN "grantedCommands" DROP DEFAULT;
ALTER TABLE "Character" ALTER COLUMN "grantedCommands" TYPE "GrantableCommand_new"[] USING ("grantedCommands"::text::"GrantableCommand_new"[]);
ALTER TYPE "GrantableCommand" RENAME TO "GrantableCommand_old";
ALTER TYPE "GrantableCommand_new" RENAME TO "GrantableCommand";
DROP TYPE "GrantableCommand_old";
ALTER TABLE "Character" ALTER COLUMN "grantedCommands" SET DEFAULT ARRAY[]::"GrantableCommand"[];
COMMIT;

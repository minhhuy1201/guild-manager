-- Class surveys become the property of one Guild, so each Guild runs its own round.
-- Hand-written instead of Prisma's `ADD COLUMN ... NOT NULL`, which fails on a table with rows, for
-- the same reason as 20261219203859_add_guild: add the column nullable, put every row from before
-- the Federation in Giang Hồ, then require it.
ALTER TABLE "ClassSurvey" ADD COLUMN "guildId" TEXT;
UPDATE "ClassSurvey" SET "guildId" = 'giang-ho';
ALTER TABLE "ClassSurvey" ALTER COLUMN "guildId" SET NOT NULL;

-- The "is one open" read now filters by Guild first.
DROP INDEX "ClassSurvey_closesAt_idx";
CREATE INDEX "ClassSurvey_guildId_closesAt_idx" ON "ClassSurvey"("guildId", "closesAt");

-- AddForeignKey
ALTER TABLE "ClassSurvey" ADD CONSTRAINT "ClassSurvey_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written instead of Prisma's `ADD COLUMN ... NOT NULL`, which fails on a table with rows, for
-- the same reason as 20261219203859_add_guild: add it nullable, put every battle day from before the
-- Federation in Giang Hồ, then require it.
ALTER TABLE "BattleSession" ADD COLUMN "guildId" TEXT;
UPDATE "BattleSession" SET "guildId" = 'giang-ho';
ALTER TABLE "BattleSession" ALTER COLUMN "guildId" SET NOT NULL;

-- Every Guild plays its own Guild War each week, so the deterministic id carries the Guild:
-- `gw-<YYYY-MM-DD>` becomes `gw-giang-ho-<YYYY-MM-DD>`. Attendance, formations and POVs follow,
-- because every foreign key to "BattleSession"("id") is ON UPDATE CASCADE. Scrims keep their cuid.
UPDATE "BattleSession"
SET "id" = 'gw-giang-ho-' || substring("id" FROM 4)
WHERE "isGuildWar" AND "id" ~ '^gw-[0-9]{4}-[0-9]{2}-[0-9]{2}$';

-- DropIndex
DROP INDEX "BattleSession_weekStart_idx";

-- CreateIndex
CREATE INDEX "BattleSession_guildId_weekStart_idx" ON "BattleSession"("guildId", "weekStart");

-- AddForeignKey
ALTER TABLE "BattleSession" ADD CONSTRAINT "BattleSession_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

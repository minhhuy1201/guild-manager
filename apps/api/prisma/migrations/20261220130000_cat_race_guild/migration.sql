-- Cat race events become the property of one Guild, and the Featured race feature goes away.
-- Hand-written instead of Prisma's `ADD COLUMN ... NOT NULL`, which fails on a table with rows, for
-- the same reason as 20261219203859_add_guild: add the column nullable, put every row from before
-- the Federation in Giang Hồ, then require it.
ALTER TABLE "CatRaceEvent" ADD COLUMN "guildId" TEXT;
UPDATE "CatRaceEvent" SET "guildId" = 'giang-ho';
ALTER TABLE "CatRaceEvent" ALTER COLUMN "guildId" SET NOT NULL;

-- The Featured race feature is dropped (docs/specs/federation.md); its flag has no other reader.
ALTER TABLE "CatRaceEvent" DROP COLUMN "featuredAt";

-- CreateIndex
CREATE INDEX "CatRaceEvent_guildId_createdAt_idx" ON "CatRaceEvent"("guildId", "createdAt");

-- AddForeignKey
ALTER TABLE "CatRaceEvent" ADD CONSTRAINT "CatRaceEvent_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

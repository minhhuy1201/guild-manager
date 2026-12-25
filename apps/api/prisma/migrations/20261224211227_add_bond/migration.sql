-- Pairs of members with a "Nhất Tuyến Khiên", one row per pair whoever declared it.

-- CreateTable
CREATE TABLE "Bond" (
    "characterAId" TEXT NOT NULL,
    "characterBId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Bond_pkey" PRIMARY KEY ("characterAId","characterBId")
);

-- Same reason as 20261220170000_discord_config_guild: a new table enables RLS itself, with no policy,
-- which denies every Data API request (docs/production.md §5).
ALTER TABLE "Bond" ENABLE ROW LEVEL SECURITY;

-- One fixed order for the two ids, so a pair has one row and nobody has a Bond with themselves.
-- COLLATE "C" compares by byte, the same order as JavaScript's `<` on the ASCII ids the API writes.
-- Prisma cannot express CHECK.
ALTER TABLE "Bond" ADD CONSTRAINT "Bond_character_order"
  CHECK ("characterAId" COLLATE "C" < "characterBId" COLLATE "C");

-- CreateIndex
CREATE INDEX "Bond_characterBId_idx" ON "Bond"("characterBId");

-- AddForeignKey
ALTER TABLE "Bond" ADD CONSTRAINT "Bond_characterAId_fkey" FOREIGN KEY ("characterAId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bond" ADD CONSTRAINT "Bond_characterBId_fkey" FOREIGN KEY ("characterBId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

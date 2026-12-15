-- CreateEnum
CREATE TYPE "PovRemovalReason" AS ENUM ('REPLACED', 'DELETED');

-- CreateTable
CREATE TABLE "Pov" (
    "id" TEXT NOT NULL,
    "battleSessionId" TEXT NOT NULL,
    "matchIndex" INTEGER NOT NULL,
    "submitterId" TEXT,
    "submitterName" TEXT NOT NULL,
    "guildClass" "GuildClass" NOT NULL,
    "teamNumber" INTEGER,
    "teamName" TEXT,
    "url" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL,
    "removedAt" TIMESTAMP(3),
    "removedReason" "PovRemovalReason",
    "hiddenAt" TIMESTAMP(3),
    "hiddenById" TEXT,

    CONSTRAINT "Pov_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PovView" (
    "id" TEXT NOT NULL,
    "povId" TEXT NOT NULL,
    "viewerId" TEXT NOT NULL,
    "viewerName" TEXT NOT NULL,
    "viewedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PovView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Pov_battleSessionId_matchIndex_idx" ON "Pov"("battleSessionId", "matchIndex");

-- CreateIndex
CREATE INDEX "Pov_submitterId_idx" ON "Pov"("submitterId");

-- CreateIndex
CREATE INDEX "PovView_povId_idx" ON "PovView"("povId");

-- AddForeignKey
ALTER TABLE "Pov" ADD CONSTRAINT "Pov_battleSessionId_fkey" FOREIGN KEY ("battleSessionId") REFERENCES "BattleSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pov" ADD CONSTRAINT "Pov_submitterId_fkey" FOREIGN KEY ("submitterId") REFERENCES "Character"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PovView" ADD CONSTRAINT "PovView_povId_fkey" FOREIGN KEY ("povId") REFERENCES "Pov"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Same reason as 20260829064510_them_bang_ten_doi: a new table enables RLS itself, with no policy,
-- which denies every Data API request (docs/production.md §5).
ALTER TABLE "Pov" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PovView" ENABLE ROW LEVEL SECURITY;

-- At most one visible POV per member per match. Partial, so replaced and deleted POVs stay as
-- history. Prisma cannot express a partial unique index.
CREATE UNIQUE INDEX "Pov_one_visible_per_match" ON "Pov"("battleSessionId", "matchIndex", "submitterId")
  WHERE "removedAt" IS NULL;

-- A removed POV always says why, and a visible one never carries a reason. Prisma cannot express CHECK.
ALTER TABLE "Pov" ADD CONSTRAINT "Pov_removed_reason_together"
  CHECK (("removedAt" IS NULL) = ("removedReason" IS NULL));

-- A formation slot can hold a Guest instead of a Member. No new table, so no RLS line: the column
-- joins `FormationSlot`, which already has RLS on (docs/production.md §5).

-- AlterTable
ALTER TABLE "FormationSlot" ADD COLUMN     "guestId" TEXT;

-- A slot holds a Member OR a Guest, never both. Prisma cannot express CHECK.
ALTER TABLE "FormationSlot" ADD CONSTRAINT "FormationSlot_one_occupant"
  CHECK (NOT ("characterId" IS NOT NULL AND "guestId" IS NOT NULL));

-- CreateIndex
CREATE INDEX "FormationSlot_guestId_idx" ON "FormationSlot"("guestId");

-- AddForeignKey
ALTER TABLE "FormationSlot" ADD CONSTRAINT "FormationSlot_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "Guest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

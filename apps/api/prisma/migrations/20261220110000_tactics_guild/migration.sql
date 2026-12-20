-- Tactics, token presets and Insignia names become the property of one Guild.
-- Hand-written instead of Prisma's `ADD COLUMN ... NOT NULL`, which fails on a table with rows, for
-- the same reason as 20261219203859_add_guild: add the column nullable, put every row from before
-- the Federation in Giang Hồ, then require it.
ALTER TABLE "Tactic" ADD COLUMN "guildId" TEXT;
UPDATE "Tactic" SET "guildId" = 'giang-ho';
ALTER TABLE "Tactic" ALTER COLUMN "guildId" SET NOT NULL;

ALTER TABLE "TacticTokenPreset" ADD COLUMN "guildId" TEXT;
UPDATE "TacticTokenPreset" SET "guildId" = 'giang-ho';
ALTER TABLE "TacticTokenPreset" ALTER COLUMN "guildId" SET NOT NULL;

ALTER TABLE "TacticInsigniaName" ADD COLUMN "guildId" TEXT;
UPDATE "TacticInsigniaName" SET "guildId" = 'giang-ho';
ALTER TABLE "TacticInsigniaName" ALTER COLUMN "guildId" SET NOT NULL;
ALTER TABLE "TacticInsigniaName" DROP CONSTRAINT "TacticInsigniaName_pkey";
ALTER TABLE "TacticInsigniaName" ADD CONSTRAINT "TacticInsigniaName_pkey" PRIMARY KEY ("guildId", "key");

-- DropIndex
DROP INDEX "Tactic_updatedAt_idx";

-- DropIndex
DROP INDEX "TacticTokenPreset_label_key";

-- CreateIndex
CREATE INDEX "Tactic_guildId_updatedAt_idx" ON "Tactic"("guildId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TacticTokenPreset_guildId_label_key" ON "TacticTokenPreset"("guildId", "label");

-- AddForeignKey
ALTER TABLE "Tactic" ADD CONSTRAINT "Tactic_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TacticTokenPreset" ADD CONSTRAINT "TacticTokenPreset_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TacticInsigniaName" ADD CONSTRAINT "TacticInsigniaName_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

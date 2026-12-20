-- CreateTable
CREATE TABLE "Guild" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "discordRoleId" TEXT,

    CONSTRAINT "Guild_pkey" PRIMARY KEY ("id")
);

-- Same reason as 20260829064510_them_bang_ten_doi: a new table enables RLS itself, with no policy,
-- which denies every Data API request (docs/production.md §5).
ALTER TABLE "Guild" ENABLE ROW LEVEL SECURITY;

-- The two Guilds of the Federation. There is no screen that creates one. The Discord role stays
-- null: a migration cannot read env, and an Admin links each Guild in the app after deploy.
INSERT INTO "Guild" ("id", "name") VALUES
    ('giang-ho', 'Mèo Mập Giang Hồ'),
    ('lon-ton', 'Mèo Mập Lon Ton');

-- Hand-written instead of Prisma's `ADD COLUMN ... NOT NULL`, which fails on a table with rows:
-- add it nullable, put every member from before the Federation in Giang Hồ, then require it.
ALTER TABLE "Character" ADD COLUMN "guildId" TEXT;
UPDATE "Character" SET "guildId" = 'giang-ho';
ALTER TABLE "Character" ALTER COLUMN "guildId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Character_guildId_idx" ON "Character"("guildId");

-- AddForeignKey
ALTER TABLE "Character" ADD CONSTRAINT "Character_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

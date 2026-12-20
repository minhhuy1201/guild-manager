-- A Guild's list of Guests: non-members a team builder places on a scrim formation. `nameKey` is
-- the trimmed, lower-cased name, so the unique index refuses a duplicate whatever its casing.

-- CreateTable
CREATE TABLE "Guest" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "nameKey" VARCHAR(50) NOT NULL,
    "guildClass" "GuildClass" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Guest_pkey" PRIMARY KEY ("id")
);

-- Same reason as 20261220170000_discord_config_guild: a new table enables RLS itself, with no policy,
-- which denies every Data API request (docs/production.md §5).
ALTER TABLE "Guest" ENABLE ROW LEVEL SECURITY;

-- CreateIndex
CREATE UNIQUE INDEX "Guest_guildId_nameKey_key" ON "Guest"("guildId", "nameKey");

-- AddForeignKey
ALTER TABLE "Guest" ADD CONSTRAINT "Guest_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "ClassChannel" (
    "guildId" TEXT NOT NULL,
    "guildClass" "GuildClass" NOT NULL,
    "channelId" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassChannel_pkey" PRIMARY KEY ("guildId","guildClass")
);

-- Same reason as 20260829064510_them_bang_ten_doi: a new table enables RLS itself, with no policy,
-- which denies every Data API request (docs/production.md §5).
ALTER TABLE "ClassChannel" ENABLE ROW LEVEL SECURITY;

-- AddForeignKey
ALTER TABLE "ClassChannel" ADD CONSTRAINT "ClassChannel_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

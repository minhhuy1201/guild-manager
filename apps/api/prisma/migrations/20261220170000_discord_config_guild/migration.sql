-- Discord configuration moves out of the environment and becomes per Guild: each Guild has its own
-- seven channels, and the class roles are one table for the whole Federation.

-- CreateEnum
CREATE TYPE "BotChannelPurpose" AS ENUM ('BANG_CHIEN', 'BAO_BAN', 'NGHICH_THUY_HAN', 'KHAM_ACC', 'GENERAL_NOTI', 'ADMIN_ALERT', 'POV');

-- Hand-written instead of Prisma's DROP COLUMN + ADD COLUMN, which would lose every configured
-- channel. Same pattern as 20261219203859_add_guild: add the column nullable, put every row from
-- before the Federation in Giang Hồ, then require it. `purpose` is cast in place: the only values
-- code ever wrote are ADMIN_ALERT, GENERAL_NOTI and POV (20261115192236 deleted the last other one),
-- and an unknown value fails the migration loudly rather than being dropped.
ALTER TABLE "BotChannel" ADD COLUMN "guildId" TEXT;
UPDATE "BotChannel" SET "guildId" = 'giang-ho';
ALTER TABLE "BotChannel" ALTER COLUMN "guildId" SET NOT NULL;
ALTER TABLE "BotChannel" DROP CONSTRAINT "BotChannel_pkey";
ALTER TABLE "BotChannel" ALTER COLUMN "purpose" TYPE "BotChannelPurpose" USING ("purpose"::"BotChannelPurpose");
ALTER TABLE "BotChannel" ADD CONSTRAINT "BotChannel_pkey" PRIMARY KEY ("guildId", "purpose");

-- CreateTable
CREATE TABLE "ClassRole" (
    "guildClass" "GuildClass" NOT NULL,
    "discordRoleId" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassRole_pkey" PRIMARY KEY ("guildClass")
);

-- Same reason as 20260829064510_them_bang_ten_doi: a new table enables RLS itself, with no policy,
-- which denies every Data API request (docs/production.md §5).
ALTER TABLE "ClassRole" ENABLE ROW LEVEL SECURITY;

-- CreateIndex
CREATE UNIQUE INDEX "ClassRole_discordRoleId_key" ON "ClassRole"("discordRoleId");

-- CreateIndex
CREATE UNIQUE INDEX "Guild_discordRoleId_key" ON "Guild"("discordRoleId");

-- AddForeignKey
ALTER TABLE "BotChannel" ADD CONSTRAINT "BotChannel_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

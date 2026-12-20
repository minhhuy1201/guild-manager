-- The "Nhật ký": one line per write of an Admin, Guild Leader or Manager, per refusal for lack of
-- permission, and per Guild move at sign-in. Entries older than 365 days are deleted by the daily
-- reminder run.

-- CreateEnum
CREATE TYPE "AuditSource" AS ENUM ('WEB', 'DISCORD', 'SIGN_IN');

-- CreateEnum
CREATE TYPE "AuditResult" AS ENUM ('SUCCESS', 'DENIED');

-- CreateTable
CREATE TABLE "AuditEntry" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "actorDiscordId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "actorRole" "GuildRole" NOT NULL,
    "actorMemberId" TEXT,
    "guildId" TEXT,
    "source" "AuditSource" NOT NULL,
    "action" TEXT NOT NULL,
    "targetId" TEXT,
    "payload" JSONB,
    "before" JSONB,
    "after" JSONB,
    "result" "AuditResult" NOT NULL,

    CONSTRAINT "AuditEntry_pkey" PRIMARY KEY ("id")
);

-- Same reason as 20261220170000_discord_config_guild: a new table enables RLS itself, with no policy,
-- which denies every Data API request (docs/production.md §5).
ALTER TABLE "AuditEntry" ENABLE ROW LEVEL SECURITY;

-- CreateIndex
CREATE INDEX "AuditEntry_guildId_at_idx" ON "AuditEntry"("guildId", "at");

-- CreateIndex
CREATE INDEX "AuditEntry_at_idx" ON "AuditEntry"("at");

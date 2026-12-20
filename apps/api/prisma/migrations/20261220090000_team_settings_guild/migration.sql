-- Team names, colours and icons become configuration of one Guild, keyed (guildId, team).
-- Hand-written instead of Prisma's `ADD COLUMN ... NOT NULL`, which fails on a table with rows, for
-- the same reason as 20261219203859_add_guild: add the column nullable, put every row from before
-- the Federation in Giang Hồ, then require it.
ALTER TABLE "TeamName" ADD COLUMN "guildId" TEXT;
UPDATE "TeamName" SET "guildId" = 'giang-ho';
ALTER TABLE "TeamName" ALTER COLUMN "guildId" SET NOT NULL;
ALTER TABLE "TeamName" DROP CONSTRAINT "TeamName_pkey";
ALTER TABLE "TeamName" ADD CONSTRAINT "TeamName_pkey" PRIMARY KEY ("guildId", "team");

ALTER TABLE "TeamColorChoice" ADD COLUMN "guildId" TEXT;
UPDATE "TeamColorChoice" SET "guildId" = 'giang-ho';
ALTER TABLE "TeamColorChoice" ALTER COLUMN "guildId" SET NOT NULL;
ALTER TABLE "TeamColorChoice" DROP CONSTRAINT "TeamColorChoice_pkey";
ALTER TABLE "TeamColorChoice" ADD CONSTRAINT "TeamColorChoice_pkey" PRIMARY KEY ("guildId", "team");

ALTER TABLE "TeamIconChoice" ADD COLUMN "guildId" TEXT;
UPDATE "TeamIconChoice" SET "guildId" = 'giang-ho';
ALTER TABLE "TeamIconChoice" ALTER COLUMN "guildId" SET NOT NULL;
ALTER TABLE "TeamIconChoice" DROP CONSTRAINT "TeamIconChoice_pkey";
ALTER TABLE "TeamIconChoice" ADD CONSTRAINT "TeamIconChoice_pkey" PRIMARY KEY ("guildId", "team");

-- The one version row (id = 1) becomes Giang Hồ's, keeping its version so an open draft stays
-- valid across the deploy; Lon Ton gets its own row. The service never creates one.
ALTER TABLE "TeamNameVersion" ADD COLUMN "guildId" TEXT;
UPDATE "TeamNameVersion" SET "guildId" = 'giang-ho';
ALTER TABLE "TeamNameVersion" ALTER COLUMN "guildId" SET NOT NULL;
ALTER TABLE "TeamNameVersion" DROP CONSTRAINT "TeamNameVersion_pkey";
ALTER TABLE "TeamNameVersion" DROP COLUMN "id";
ALTER TABLE "TeamNameVersion" ADD CONSTRAINT "TeamNameVersion_pkey" PRIMARY KEY ("guildId");
INSERT INTO "TeamNameVersion" ("guildId", "version") VALUES ('lon-ton', 0);

-- AddForeignKey
ALTER TABLE "TeamName" ADD CONSTRAINT "TeamName_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamColorChoice" ADD CONSTRAINT "TeamColorChoice_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamIconChoice" ADD CONSTRAINT "TeamIconChoice_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamNameVersion" ADD CONSTRAINT "TeamNameVersion_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

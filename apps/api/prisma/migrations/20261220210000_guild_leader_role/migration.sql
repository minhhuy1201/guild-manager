-- The Guild Leader ("Đương Gia") role: every power inside one Guild, at most five per Guild.
--
-- Nothing else in this migration: Postgres refuses to use an enum value in the same transaction that
-- added it ("unsafe use of new value"), so no row is written with GUILD_LEADER here. An Admin appoints
-- each Guild Leader in the members tab.

-- AlterEnum
ALTER TYPE "GuildRole" ADD VALUE 'GUILD_LEADER' BEFORE 'MANAGER';

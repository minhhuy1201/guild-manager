import { BotChannelPurpose, GuildClass } from '@guild/shared/enums';
import {
  classRolesSchema,
  guildDiscordConfigSchema,
  guildSummarySchema,
  type ClassRoles,
  type GuildDiscordConfig,
  type GuildSummary,
} from '@guild/shared/schemas';

import { verifyResponse } from '../../config';

/** The Guild columns the codec needs. */
export type GuildRow = {
  id: string;
  name: string;
  discordRoleId: string | null;
};

/** A configured channel of one Guild; `purpose` is matched against the shared enum's values. */
export type BotChannelRow = {
  purpose: string;
  channelId: string;
};

/** A class with a chat channel picked in one Guild; `guildClass` is matched like `ClassRoleRow`'s. */
export type ClassChannelRow = {
  guildClass: string;
  channelId: string;
};

/** A class with a role picked; `guildClass` is matched against the shared enum's values. */
export type ClassRoleRow = {
  guildClass: string;
  discordRoleId: string;
};

/**
 * Turn a Guild row into the summary a picker or a header shows.
 * @param row - Row read from Prisma
 * @returns The contract-shaped Guild
 */
export function toGuildSummary(row: GuildRow): GuildSummary {
  return verifyResponse(guildSummarySchema, {
    id: row.id,
    name: row.name,
    isLinked: row.discordRoleId !== null,
  } satisfies GuildSummary);
}

/**
 * Turn a Guild row and its channel rows into the configuration the "Bang hội" tab shows. A purpose
 * or a class with no row is null.
 * @param row - The Guild row
 * @param channels - Its configured channels
 * @param classChannels - Its configured class channels
 * @returns Every purpose and every class, configured or not
 */
export function toGuildDiscordConfig(
  row: GuildRow,
  channels: readonly BotChannelRow[],
  classChannels: readonly ClassChannelRow[],
): GuildDiscordConfig {
  const byPurpose = new Map(
    channels.map((channel) => [channel.purpose, channel.channelId]),
  );
  const byClass = new Map(
    classChannels.map((channel) => [channel.guildClass, channel.channelId]),
  );

  return verifyResponse(guildDiscordConfigSchema, {
    guildId: row.id,
    guildName: row.name,
    roleId: row.discordRoleId,
    channels: Object.fromEntries(
      Object.values(BotChannelPurpose).map((purpose) => [
        purpose,
        byPurpose.get(purpose) ?? null,
      ]),
    ) as GuildDiscordConfig['channels'],
    classChannels: Object.fromEntries(
      Object.values(GuildClass).map((guildClass) => [
        guildClass,
        byClass.get(guildClass) ?? null,
      ]),
    ) as GuildDiscordConfig['classChannels'],
  } satisfies GuildDiscordConfig);
}

/**
 * Turn the class role rows into one entry per class. A class with no row is null.
 * @param rows - The class roles picked
 * @returns Every class, picked or not
 */
export function toClassRoles(rows: readonly ClassRoleRow[]): ClassRoles {
  const byClass = new Map(
    rows.map((row) => [row.guildClass, row.discordRoleId]),
  );

  return verifyResponse(
    classRolesSchema,
    Object.fromEntries(
      Object.values(GuildClass).map((guildClass) => [
        guildClass,
        byClass.get(guildClass) ?? null,
      ]),
    ) as ClassRoles,
  );
}

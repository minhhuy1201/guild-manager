import type { DiscordChannelKind } from '@guild/shared/enums';
import type {
  DiscordChannelOption,
  DiscordRoleOption,
} from '@guild/shared/schemas';
import { z } from 'zod';

/** The fields of a Discord role object the dropdowns read. */
export const serverRoleSchema = z.object({
  id: z.string(),
  name: z.string(),
  position: z.number(),
  /** "whether this role is managed by an integration" (a bot's own role, a booster role) */
  managed: z.boolean(),
});

export type ServerRole = z.infer<typeof serverRoleSchema>;

/** The fields of a Discord channel object the dropdowns read; `name` and the rest are optional. */
export const serverChannelSchema = z.object({
  id: z.string(),
  type: z.number(),
  name: z.string().nullish(),
  position: z.number().optional(),
  parent_id: z.string().nullish(),
});

export type ServerChannel = z.infer<typeof serverChannelSchema>;

/** Discord channel types (https://docs.discord.com/developers/resources/channel). */
const CHANNEL_TYPE = {
  text: 0,
  category: 4,
  announcement: 5,
  forum: 15,
  media: 16,
} as const;

/** The channel types a dropdown can offer, by the kind the web filters on. */
const KIND_BY_TYPE: ReadonlyMap<number, DiscordChannelKind> = new Map([
  [CHANNEL_TYPE.text, 'text'],
  [CHANNEL_TYPE.announcement, 'announcement'],
  [CHANNEL_TYPE.forum, 'forum'],
  [CHANNEL_TYPE.media, 'media'],
]);

/**
 * The roles a Guild or a class can be marked with, highest first as Discord lists them.
 *
 * Drops `@everyone` (its id is the server's) and every role managed by an integration: no member is
 * given either by hand, so neither can mean "belongs to this Guild".
 * @param serverId - The Discord server id
 * @param roles - Every role of the server
 * @returns The options for a role dropdown
 */
export function toRoleOptions(
  serverId: string,
  roles: readonly ServerRole[],
): DiscordRoleOption[] {
  return roles
    .filter((role) => role.id !== serverId && !role.managed)
    .toSorted((a, b) => b.position - a.position)
    .map((role) => ({ id: role.id, name: role.name }));
}

/**
 * The text, announcement, forum and media channels, in the order Discord shows them: top-level channels first, then
 * by category, then by position inside it.
 * @param channels - Every channel of the server the bot can see
 * @returns The options for a channel dropdown
 */
export function toChannelOptions(
  channels: readonly ServerChannel[],
): DiscordChannelOption[] {
  const categories = new Map(
    channels
      .filter((channel) => channel.type === CHANNEL_TYPE.category)
      .map((category) => [category.id, category]),
  );

  /**
   * Where a channel's category sits; a top-level channel sorts before every category.
   * @param channel - The channel
   * @returns The category's position, or -1 at the top level
   */
  const categoryPosition = (channel: ServerChannel): number => {
    const category = channel.parent_id && categories.get(channel.parent_id);

    return category ? (category.position ?? 0) : -1;
  };

  return channels
    .toSorted(
      (a, b) =>
        categoryPosition(a) - categoryPosition(b) ||
        (a.position ?? 0) - (b.position ?? 0),
    )
    .flatMap((channel) => {
      const kind = KIND_BY_TYPE.get(channel.type);

      // Voice, stage and category channels have no kind and drop out here.
      return kind
        ? [
            {
              id: channel.id,
              name: channel.name ?? channel.id,
              kind,
              category:
                (channel.parent_id &&
                  categories.get(channel.parent_id)?.name) ||
                null,
            },
          ]
        : [];
    });
}

import { ConflictException, Injectable } from '@nestjs/common';
import type { BotChannelPurpose, GuildClass } from '@guild/shared/enums';
import {
  discordServerOptionsSchema,
  type ClassRoles,
  type DiscordServerOptions,
  type GuildDiscordConfig,
  type GuildId,
  type GuildSummary,
  type UpdateGuildDiscordConfigInput,
} from '@guild/shared/schemas';

import type { GuildDirectory } from '../../common';
import { verifyResponse } from '../../config';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { DiscordServerClient } from './discord-server.client';
import {
  toClassRoles,
  toGuildDiscordConfig,
  toGuildSummary,
} from './guilds.codec';

/** Shown when the role picked for a Guild already marks the other one. */
const ROLE_TAKEN =
  'Role này đang là role của bang khác. Mỗi bang cần một role riêng.';

/** Shown when the role picked for a Guild is already the role of a class. */
const ROLE_IS_CLASS_ROLE =
  'Role này đang là role của một lưu phái. Role của bang phải khác role lưu phái.';

/** Shown when a class role picked is already the role that marks a Guild. */
const CLASS_ROLE_IS_GUILD_ROLE =
  'Role này đang là role của một bang. Role lưu phái phải khác role bang.';

/** Prisma error code for a unique constraint violation. */
const UNIQUE_VIOLATION = 'P2002';

/**
 * The one owner of the Guild rows and of the Discord configuration hanging off them: each Guild's
 * role and channels, and the class roles of the whole Federation. Nothing else reads or writes
 * `BotChannel` or `ClassRole`.
 */
@Injectable()
export class GuildsService implements GuildDirectory {
  /**
   * The Guild ids, read once per process. The rows are inserted by migration and no code adds or
   * removes one, so the set cannot change while the process runs; caching it spares the request
   * guard a query on every request.
   */
  private cachedIds: Promise<readonly GuildId[]> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly server: DiscordServerClient,
  ) {}

  /**
   * Every Guild id.
   * @returns The ids of the Guild rows
   */
  ids(): Promise<readonly GuildId[]> {
    this.cachedIds ??= this.readIds();

    return this.cachedIds;
  }

  /**
   * Every Guild, for an Admin's picker.
   * @returns The Guilds ordered by id
   */
  async list(): Promise<GuildSummary[]> {
    const rows = await this.prisma.guild.findMany({ orderBy: { id: 'asc' } });

    return rows.map(toGuildSummary);
  }

  /**
   * Each Guild with the Discord role that marks its members, for the sign-in to tell which Guild a
   * role puts someone in.
   * @returns Every Guild; `discordRoleId` is null while a Guild is not linked to Discord
   */
  async roleMarks(): Promise<{ id: GuildId; discordRoleId: string | null }[]> {
    return this.prisma.guild.findMany({
      select: { id: true, discordRoleId: true },
      orderBy: { id: 'asc' },
    });
  }

  /**
   * The class each configured class role stands for.
   * @returns Discord role id -> class; empty while no class role is picked
   */
  async classOfRole(): Promise<Map<string, GuildClass>> {
    const rows = await this.prisma.classRole.findMany();

    return new Map(
      rows.map((row) => [row.discordRoleId, row.guildClass as GuildClass]),
    );
  }

  /**
   * One Guild's Discord role and channels.
   * @param guildId - The Guild
   * @returns Its configuration, null where nothing is picked
   * @throws Error when the Guild row is missing: the id came from the request guard, which only
   *   accepts existing Guilds, so a miss is a broken database
   */
  async discordConfig(guildId: GuildId): Promise<GuildDiscordConfig> {
    const guild = await this.prisma.guild.findUniqueOrThrow({
      where: { id: guildId },
      include: { botChannels: true },
    });

    return toGuildDiscordConfig(guild, guild.botChannels);
  }

  /**
   * Replace one Guild's role and channels.
   * @param guildId - The Guild
   * @param input - The role and every channel; null clears one
   * @returns The configuration as saved
   * @throws ConflictException when the role already marks another Guild or stands for a class
   */
  async updateDiscordConfig(
    guildId: GuildId,
    input: UpdateGuildDiscordConfigInput,
  ): Promise<GuildDiscordConfig> {
    if (input.roleId !== null) {
      const holder = await this.prisma.guild.findFirst({
        where: { discordRoleId: input.roleId, id: { not: guildId } },
      });
      if (holder) throw new ConflictException(ROLE_TAKEN);

      // A class role that also marked a Guild would put the sign-in of the other Guild's members
      // into this one.
      const classRole = await this.prisma.classRole.findFirst({
        where: { discordRoleId: input.roleId },
      });
      if (classRole) throw new ConflictException(ROLE_IS_CLASS_ROLE);
    }

    const picked = Object.entries(input.channels).flatMap(
      ([purpose, channelId]) =>
        channelId === null
          ? []
          : [{ guildId, purpose: purpose as BotChannelPurpose, channelId }],
    );

    try {
      await this.prisma.$transaction([
        this.prisma.guild.update({
          where: { id: guildId },
          data: { discordRoleId: input.roleId },
        }),
        this.prisma.botChannel.deleteMany({ where: { guildId } }),
        this.prisma.botChannel.createMany({ data: picked }),
      ]);
    } catch (error) {
      // The check above and this write are two steps: another save can take the role in between,
      // and `Guild_discordRoleId_key` then rejects this one. Only that constraint (or a concurrent
      // channel save, whose retry is the caller's) reaches here as P2002.
      if (isUniqueViolation(error)) throw new ConflictException(ROLE_TAKEN);
      throw error;
    }

    return this.discordConfig(guildId);
  }

  /**
   * Point one purpose of one Guild at a channel, for `/cau-hinh-kenh`.
   * @param guildId - The Guild
   * @param purpose - What the channel is for
   * @param channelId - Discord channel id
   * @returns A promise resolving once the row is written
   */
  async setChannel(
    guildId: GuildId,
    purpose: BotChannelPurpose,
    channelId: string,
  ): Promise<void> {
    await this.prisma.botChannel.upsert({
      where: { guildId_purpose: { guildId, purpose } },
      create: { guildId, purpose, channelId },
      update: { channelId },
    });
  }

  /**
   * The role of each class, for the whole Federation.
   * @returns Every class, null where no role is picked
   */
  async classRoles(): Promise<ClassRoles> {
    return toClassRoles(await this.prisma.classRole.findMany());
  }

  /**
   * Replace the class roles.
   * @param input - Every class; null clears one. Already checked to hold no role twice
   * @returns The class roles as saved
   * @throws ConflictException when a picked role already marks a Guild
   */
  async setClassRoles(input: ClassRoles): Promise<ClassRoles> {
    const picked = Object.entries(input).flatMap(
      ([guildClass, discordRoleId]) =>
        discordRoleId === null
          ? []
          : [{ guildClass: guildClass as GuildClass, discordRoleId }],
    );

    const guildRole = await this.prisma.guild.findFirst({
      where: { discordRoleId: { in: picked.map((row) => row.discordRoleId) } },
    });
    if (guildRole) throw new ConflictException(CLASS_ROLE_IS_GUILD_ROLE);

    await this.prisma.$transaction([
      this.prisma.classRole.deleteMany(),
      this.prisma.classRole.createMany({ data: picked }),
    ]);

    return this.classRoles();
  }

  /**
   * What the dropdowns of the "Bang hội" tab offer, read live from the Discord server.
   * @returns The server's roles and the channels the bot can post to
   * @throws BadGatewayException when Discord cannot be read
   */
  async serverOptions(): Promise<DiscordServerOptions> {
    const [roles, channels] = await Promise.all([
      this.server.roles(),
      this.server.channels(),
    ]);

    return verifyResponse(discordServerOptionsSchema, {
      roles,
      channels,
    } satisfies DiscordServerOptions);
  }

  /**
   * Read the ids from the database. A failed read is not kept, so the next call tries again.
   * @returns The ids of the Guild rows
   */
  private async readIds(): Promise<readonly GuildId[]> {
    try {
      const rows = await this.prisma.guild.findMany({ select: { id: true } });

      return rows.map((row) => row.id);
    } catch (error) {
      this.cachedIds = null;
      throw error;
    }
  }
}

/**
 * Whether this error is a Prisma unique constraint violation.
 * @param error - The caught error
 * @returns true for P2002
 */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === UNIQUE_VIOLATION
  );
}

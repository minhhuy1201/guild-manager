import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  DiscordChannelOption,
  DiscordRoleOption,
} from '@guild/shared/schemas';
import { z } from 'zod';

import type { Env } from '../../config';
import {
  serverChannelSchema,
  serverRoleSchema,
  toChannelOptions,
  toRoleOptions,
} from './discord-server-options';

/** Base of Discord's REST API, the same version the bot posts with. */
const DISCORD_API_BASE = 'https://discord.com/api/v10';

/** How long one list call may take before it is abandoned, as for the bot's own calls. */
const REQUEST_TIMEOUT_MS = 15_000;

/** Shown in the "Bang hội" tab when the lists cannot be read; there is no field to type an id into. */
const UNREACHABLE =
  'Không lấy được danh sách role và kênh từ Discord. Kiểm tra bot còn trong server ' +
  '(DISCORD_GUILD_ID đúng server) rồi tải lại trang.';

/**
 * Reads the Discord server's roles and channels with the bot token, for the dropdowns of the
 * "Bang hội" tab. Both lists are read live on every call: they change in Discord, not here.
 *
 * Verified against the local test application on 2026-12-20 (docs/decisions/federation.md): both
 * calls answer 200 with the bot token alone.
 */
@Injectable()
export class DiscordServerClient {
  private readonly logger = new Logger(DiscordServerClient.name);

  constructor(private readonly config: ConfigService<Env, true>) {}

  /**
   * The roles a Guild or a class can be marked with.
   * @returns The role options, highest first
   * @throws BadGatewayException when Discord cannot be read
   */
  async roles(): Promise<DiscordRoleOption[]> {
    const roles = await this.read('roles', z.array(serverRoleSchema));

    return toRoleOptions(this.serverId, roles);
  }

  /**
   * The channels the bot can see and post to.
   * @returns The channel options in Discord's order
   * @throws BadGatewayException when Discord cannot be read
   */
  async channels(): Promise<DiscordChannelOption[]> {
    return toChannelOptions(
      await this.read('channels', z.array(serverChannelSchema)),
    );
  }

  /** The Discord server id of the Federation. */
  private get serverId(): string {
    return this.config.get('DISCORD_GUILD_ID', { infer: true });
  }

  /**
   * GET one list of the server and parse it.
   * @param path - `roles` or `channels`
   * @param schema - The shape of the answer
   * @returns The parsed list
   * @throws BadGatewayException on a refusal, a timeout or an answer of another shape
   */
  private async read<T>(
    path: 'roles' | 'channels',
    schema: z.ZodType<T>,
  ): Promise<T> {
    try {
      const response = await fetch(
        `${DISCORD_API_BASE}/guilds/${this.serverId}/${path}`,
        {
          headers: {
            Authorization: `Bot ${this.config.get('DISCORD_BOT_TOKEN', { infer: true })}`,
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        },
      );

      if (!response.ok) {
        throw new Error(
          `Discord từ chối đọc ${path} của server (${response.status}): ${await response.text()}`,
        );
      }

      return schema.parse(await response.json());
    } catch (error) {
      // The cause stays in the log; the admin reads what to check.
      this.logger.error(`Không đọc được ${path} của server`, error as Error);
      throw new BadGatewayException(UNREACHABLE);
    }
  }
}

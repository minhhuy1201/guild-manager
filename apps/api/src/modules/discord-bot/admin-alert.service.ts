import { Injectable, Logger } from '@nestjs/common';
import { BotChannelPurpose } from '@guild/shared/enums';
import type { GuildId } from '@guild/shared/schemas';

import { BotChannelService } from './bot-channel.service';
import type { MessagePayload } from './commands/command.types';
import { missingChannelMessage } from './discord-config';
import { DiscordRestClient } from './discord-rest';

/**
 * Posts to the channel a Guild picked as "Cảnh báo admin".
 *
 * Shared by the attendance reminder and the Team notices, so both report their trouble to the same
 * place and in the same never-throwing way.
 */
@Injectable()
export class AdminAlertService {
  private readonly logger = new Logger(AdminAlertService.name);

  constructor(
    private readonly channels: BotChannelService,
    private readonly rest: DiscordRestClient,
  ) {}

  /**
   * Post one message to a Guild's admin channel. Never throws: an alert always follows some other
   * work, and failing to report must not turn that work's own result into a failure.
   *
   * Takes a builder rather than the message so that building it is covered by the same rule: a
   * message that cannot be built is logged like one that cannot be sent.
   *
   * @param guildId - The Guild the trouble belongs to
   * @param build - Builds the message to post; null means there is nothing to report
   */
  async post(
    guildId: GuildId,
    build: () => MessagePayload | null,
  ): Promise<void> {
    try {
      const payload = build();
      if (!payload) return;

      const { channelId, guildName } = await this.channels.find(
        guildId,
        BotChannelPurpose.ADMIN_ALERT,
      );
      if (!channelId) {
        this.logger.warn(
          missingChannelMessage(guildName, BotChannelPurpose.ADMIN_ALERT),
        );

        return;
      }
      await this.rest.postMessage(channelId, payload);
    } catch (error) {
      // Swallowed: see above. The log is the only place left to say it.
      this.logger.error('Không gửi được tin cảnh báo admin', error as Error);
    }
  }
}

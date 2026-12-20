import { ConflictException, ForbiddenException } from '@nestjs/common';

import { BotChannelService } from '../bot-channel.service';
import { CatRaceAnnouncerService } from '../cat-race-announcer.service';
import { DiscordApiError } from '../discord-rest';
import { guildDiscordConfig } from './guild-discord.fixture';

const GUILD = 'lon-ton';

const ANNOUNCEMENT = {
  eventName: 'Quà',
  prizes: [{ name: 'Tiền mặt', winners: [{ discordId: '1', name: 'An' }] }],
};

function build(channelId: string | null = 'chan') {
  const catRace = {
    announcement: jest.fn().mockResolvedValue(ANNOUNCEMENT),
    markAnnounced: jest.fn().mockResolvedValue(undefined),
  };
  const guilds = {
    discordConfig: jest
      .fn()
      .mockResolvedValue(
        guildDiscordConfig(channelId ? { GENERAL_NOTI: channelId } : {}),
      ),
  };
  const channels = new BotChannelService(guilds as never);
  const rest = { postMessage: jest.fn().mockResolvedValue(undefined) };
  const service = new CatRaceAnnouncerService(
    catRace as never,
    channels,
    rest as never,
  );

  return { service, catRace, guilds, rest };
}

describe('CatRaceAnnouncerService', () => {
  it("posts to the Guild's GENERAL_NOTI channel, then marks the event announced", async () => {
    const { service, catRace, guilds, rest } = build();

    await service.announce(GUILD, 'e1');

    expect(guilds.discordConfig).toHaveBeenCalledWith(GUILD);
    expect(rest.postMessage).toHaveBeenCalledWith('chan', expect.anything());
    expect(catRace.announcement).toHaveBeenCalledWith(GUILD, 'e1');
    expect(catRace.markAnnounced).toHaveBeenCalledWith(GUILD, 'e1');
    expect(rest.postMessage.mock.invocationCallOrder[0]).toBeLessThan(
      catRace.markAnnounced.mock.invocationCallOrder[0],
    );
  });

  it('answers 409 naming the Guild and the channel, and posts nothing, when the Guild picked no channel', async () => {
    const { service, catRace, rest } = build(null);

    await expect(service.announce(GUILD, 'e1')).rejects.toThrow(
      ConflictException,
    );
    await expect(service.announce(GUILD, 'e1')).rejects.toThrow(
      'Mèo Mập Giang Hồ chưa chọn kênh "Thông báo chung". ADMIN chọn trong /thiet-lap, tab "Bang hội".',
    );
    expect(rest.postMessage).not.toHaveBeenCalled();
    expect(catRace.markAnnounced).not.toHaveBeenCalled();
  });

  it('turns a Discord 403 into a Vietnamese refusal and does not mark', async () => {
    const { service, catRace, rest } = build();
    rest.postMessage.mockRejectedValue(new DiscordApiError(403, 'chan', '{}'));

    await expect(service.announce(GUILD, 'e1')).rejects.toThrow(
      ForbiddenException,
    );
    expect(catRace.markAnnounced).not.toHaveBeenCalled();
  });

  it('rethrows any other failure without marking', async () => {
    const { service, catRace, rest } = build();
    const failure = new DiscordApiError(500, 'chan', '{}');
    rest.postMessage.mockRejectedValue(failure);

    await expect(service.announce(GUILD, 'e1')).rejects.toBe(failure);
    expect(catRace.markAnnounced).not.toHaveBeenCalled();
  });
});

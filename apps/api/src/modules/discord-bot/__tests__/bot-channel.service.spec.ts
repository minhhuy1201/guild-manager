import { BotChannelPurpose } from '@guild/shared/enums';
import type { GuildDiscordConfig } from '@guild/shared/schemas';

import type { GuildsService } from '../../guilds/guilds.public';
import { BotChannelService } from '../bot-channel.service';
import { guildDiscordConfig } from './guild-discord.fixture';

/**
 * A service over a fake GuildsService holding one Guild's configuration.
 * @param config - What `discordConfig` resolves to
 * @returns The service and the fake's mocks
 */
function setup(config: GuildDiscordConfig) {
  const discordConfig = jest.fn().mockResolvedValue(config);
  const setChannel = jest.fn().mockResolvedValue(undefined);
  const guilds = { discordConfig, setChannel } as unknown as GuildsService;

  return { service: new BotChannelService(guilds), discordConfig, setChannel };
}

describe('BotChannelService', () => {
  it('find: kênh của đúng bang, kèm tên bang', async () => {
    const { service, discordConfig } = setup(
      guildDiscordConfig({ POV: '424242424242424242' }),
    );

    await expect(
      service.find('lon-ton', BotChannelPurpose.POV),
    ).resolves.toEqual({
      channelId: '424242424242424242',
      guildName: 'Mèo Mập Giang Hồ',
    });
    expect(discordConfig).toHaveBeenCalledWith('lon-ton');
  });

  // Not a failure: the caller decides (the admin alert logs, the POV reports NO_CHANNEL).
  it('find: null khi bang chưa chọn kênh đó', async () => {
    const { service } = setup(guildDiscordConfig({}));

    await expect(
      service.find('giang-ho', BotChannelPurpose.POV),
    ).resolves.toEqual({ channelId: null, guildName: 'Mèo Mập Giang Hồ' });
  });

  it('channelFor: báo lỗi nêu tên bang và tên kênh khi chưa chọn', async () => {
    const { service } = setup(guildDiscordConfig({}));

    await expect(
      service.channelFor('giang-ho', BotChannelPurpose.GENERAL_NOTI),
    ).rejects.toThrow(
      'Mèo Mập Giang Hồ chưa chọn kênh "Thông báo chung". ADMIN chọn trong /thiet-lap, tab "Bang hội".',
    );
  });

  it('set: ghi kênh cho đúng bang qua GuildsService', async () => {
    const { service, setChannel } = setup(guildDiscordConfig({}));

    await service.set('lon-ton', BotChannelPurpose.KHAM_ACC, '999');

    expect(setChannel).toHaveBeenCalledWith(
      'lon-ton',
      BotChannelPurpose.KHAM_ACC,
      '999',
    );
  });
});

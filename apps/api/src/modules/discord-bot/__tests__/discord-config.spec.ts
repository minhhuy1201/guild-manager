import { ConflictException } from '@nestjs/common';
import { BotChannelPurpose } from '@guild/shared/enums';

import { requireChannel, requireRole } from '../discord-config';
import { guildDiscordConfig } from './guild-discord.fixture';

describe('requireChannel', () => {
  it('trả về kênh bang đã chọn', () => {
    expect(
      requireChannel(
        guildDiscordConfig({ BAO_BAN: '123' }),
        BotChannelPurpose.BAO_BAN,
      ),
    ).toBe('123');
  });

  it('kênh chưa chọn: 409 nêu tên bang và tên kênh, chỉ chỗ sửa', () => {
    const run = () =>
      requireChannel(guildDiscordConfig({}), BotChannelPurpose.NGHICH_THUY_HAN);

    expect(run).toThrow(ConflictException);
    expect(run).toThrow(
      'Mèo Mập Giang Hồ chưa chọn kênh "Nghịch Thuỷ Hàn". ADMIN chọn trong /thiet-lap, tab "Bang hội".',
    );
  });
});

describe('requireRole', () => {
  it('trả về role bang', () => {
    expect(requireRole(guildDiscordConfig({}, '555'))).toBe('555');
  });

  it('bang chưa nối Discord: 409 nêu tên bang', () => {
    expect(() => requireRole(guildDiscordConfig({}, null))).toThrow(
      'Mèo Mập Giang Hồ chưa nối Discord: chưa chọn role bang để ping. ADMIN chọn trong /thiet-lap, tab "Bang hội".',
    );
  });
});

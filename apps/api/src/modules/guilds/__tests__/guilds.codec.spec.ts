import { BotChannelPurpose, GuildClass } from '@guild/shared/enums';

import {
  toClassRoles,
  toGuildDiscordConfig,
  toGuildSummary,
} from '../guilds.codec';

const GUILD = {
  id: 'giang-ho',
  name: 'Mèo Mập Giang Hồ',
  discordRoleId: '11111111111111111',
};

describe('guilds.codec', () => {
  it('toGuildSummary: đã nối Discord khi có role', () => {
    expect(toGuildSummary(GUILD).isLinked).toBe(true);
    expect(toGuildSummary({ ...GUILD, discordRoleId: null }).isLinked).toBe(
      false,
    );
  });

  it('toGuildDiscordConfig: mục đích chưa chọn kênh là null, đủ mọi mục đích', () => {
    const [first] = Object.values(BotChannelPurpose);
    const config = toGuildDiscordConfig(
      GUILD,
      [{ purpose: first, channelId: '99999999999999999' }],
      [],
    );

    expect(config).toMatchObject({
      guildId: 'giang-ho',
      guildName: 'Mèo Mập Giang Hồ',
      roleId: '11111111111111111',
    });
    expect(Object.keys(config.channels).sort()).toEqual(
      Object.values(BotChannelPurpose).sort(),
    );
    expect(config.channels[first]).toBe('99999999999999999');
    expect(
      Object.values(config.channels).filter((id) => id === null),
    ).toHaveLength(Object.values(BotChannelPurpose).length - 1);
  });

  it('toGuildDiscordConfig: lưu phái chưa chọn kênh là null, đủ tám lưu phái', () => {
    const config = toGuildDiscordConfig(
      GUILD,
      [],
      [{ guildClass: GuildClass.TO_VAN, channelId: '99999999999999999' }],
    );

    expect(config.classChannels).toEqual({
      CUU_LINH: null,
      HUYEN_CO: null,
      HUYET_HA: null,
      LONG_NGAM: null,
      THAN_TUONG: null,
      THIET_Y: null,
      TOAI_MONG: null,
      TO_VAN: '99999999999999999',
    });
  });

  it('toClassRoles: phái chưa chọn role là null, đủ mọi phái', () => {
    const [first] = Object.values(GuildClass);
    const roles = toClassRoles([
      { guildClass: first, discordRoleId: '44444444444444444' },
    ]);

    expect(Object.keys(roles).sort()).toEqual(Object.values(GuildClass).sort());
    expect(roles[first]).toBe('44444444444444444');
    expect(Object.values(roles).filter((id) => id === null)).toHaveLength(
      Object.values(GuildClass).length - 1,
    );
  });
});

import { BotChannelPurpose, Capability, GuildClass } from '@guild/shared/enums';
import type { GuildDiscordConfig } from '@guild/shared/schemas';

import { CapabilityGuard, JwtAuthGuard } from '../../../common';
import { accessOf, guardsOf } from '../../../__tests__/guards-of';
import { GuildsService } from '../../guilds/guilds.public';
import { AnnouncementLinksController } from '../announcement-links.controller';

const GUILD = 'lon-ton';
const ROLE = '100000000000000001';
const CHANNEL = '200000000000000001';

/** A Guild configuration with every channel unpicked, then overridden. */
function config(
  roleId: string | null,
  baoBan: string | null,
): GuildDiscordConfig {
  const channels = Object.fromEntries(
    Object.values(BotChannelPurpose).map((purpose) => [purpose, null]),
  ) as GuildDiscordConfig['channels'];

  return {
    guildId: GUILD,
    guildName: 'Lon Ton',
    roleId,
    channels: { ...channels, [BotChannelPurpose.BAO_BAN]: baoBan },
    classChannels: Object.fromEntries(
      Object.values(GuildClass).map((guildClass) => [guildClass, null]),
    ) as GuildDiscordConfig['classChannels'],
  };
}

/**
 * Build the controller over a stubbed Guilds service.
 * @param value - What the Guild's configuration reads as
 * @returns The controller and the stub
 */
function build(value: GuildDiscordConfig) {
  const guilds = { discordConfig: jest.fn().mockResolvedValue(value) };
  const controller = new AnnouncementLinksController(
    guilds as unknown as GuildsService,
  );

  return { controller, guilds };
}

describe('AnnouncementLinksController', () => {
  it('đòi quyền xếp team, không đòi Đương Gia', () => {
    expect(guardsOf(AnnouncementLinksController)).toEqual([
      JwtAuthGuard,
      CapabilityGuard,
    ]);
    expect(accessOf(AnnouncementLinksController)).toEqual({
      kind: 'capability',
      capability: Capability.TEAM_BUILDER,
    });
  });

  it('trả role bang và kênh Báo bận của bang đang chọn', async () => {
    const { controller, guilds } = build(config(ROLE, CHANNEL));

    await expect(controller.getLinks(GUILD)).resolves.toEqual({
      guildRoleId: ROLE,
      baoBanChannelId: CHANNEL,
    });
    expect(guilds.discordConfig).toHaveBeenCalledWith(GUILD);
  });

  it('chưa chọn thì trả null, không chuỗi rỗng', async () => {
    const { controller } = build(config(null, null));

    await expect(controller.getLinks(GUILD)).resolves.toEqual({
      guildRoleId: null,
      baoBanChannelId: null,
    });
  });
});

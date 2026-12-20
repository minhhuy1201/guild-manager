import { ForbiddenException } from '@nestjs/common';
import { GuildClass, GuildRole } from '@guild/shared/enums';
import type { PovRow } from '@guild/shared/schemas';

import { DiscordApiError } from '../discord-rest';
import { POV_GUILD_WAR_COLOR } from '../discord.constants';
import { PovAnnouncerService } from '../pov-announcer.service';

/** The active Guild every call in this spec acts in. */
const GUILD = 'giang-ho';

const MEMBER = { memberId: 'm1', role: GuildRole.MEMBER, capabilities: [] };
const INPUT = { sessionId: 's1', matchIndex: 2, url: 'https://youtu.be/x' };
const POV: PovRow = {
  id: 'pov1',
  sessionId: 's1',
  matchIndex: 2,
  matchLabel: 'GW 13/12 · trận 2',
  submitterName: 'Mèo Béo',
  guildClass: GuildClass.THAN_TUONG,
  teamNumber: 3,
  teamName: 'Hổ',
  submittedAt: '2026-12-13T14:00:00.000Z',
  label: 'VISIBLE',
  isMine: true,
};

function build(channelId: string | null = 'chan') {
  const povs = { submit: jest.fn().mockResolvedValue(POV) };
  const battleSessions = {
    findById: jest.fn().mockResolvedValue({
      id: 's1',
      dateTime: '2026-12-13T13:30:00.000Z',
      isGuildWar: true,
    }),
  };
  const channels = {
    find: jest
      .fn()
      .mockResolvedValue({ channelId, guildName: 'Mèo Mập Giang Hồ' }),
  };
  const rest = { postMessage: jest.fn().mockResolvedValue(undefined) };
  const config = { get: () => 'https://web.test' };
  const service = new PovAnnouncerService(
    povs as never,
    battleSessions as never,
    channels as never,
    rest as never,
    config as never,
  );

  return { service, povs, channels, rest };
}

describe('PovAnnouncerService', () => {
  it('saves, then posts to the POV channel', async () => {
    const { service, povs, channels, rest } = build();

    const outcome = await service.submitAndPost(GUILD, MEMBER, INPUT);

    expect(outcome).toEqual({ posted: true, pov: POV });
    expect(povs.submit).toHaveBeenCalledWith(GUILD, MEMBER, INPUT);
    expect(channels.find).toHaveBeenCalledWith(GUILD, 'POV');
    const [channel, message] = rest.postMessage.mock.calls[0] as [
      string,
      { embeds: { title: string; color: number }[] },
    ];
    expect(channel).toBe('chan');
    expect(message.embeds[0]).toEqual(
      expect.objectContaining({ title: 'Mèo Béo', color: POV_GUILD_WAR_COLOR }),
    );
  });

  it('keeps the POV and reports NO_CHANNEL when none is configured', async () => {
    const { service, rest } = build(null);

    await expect(service.submitAndPost(GUILD, MEMBER, INPUT)).resolves.toEqual({
      posted: false,
      pov: POV,
      reason: 'NO_CHANNEL',
    });
    expect(rest.postMessage).not.toHaveBeenCalled();
  });

  it('keeps the POV and reports DISCORD_FAILED when Discord refuses', async () => {
    const { service, rest } = build();
    rest.postMessage.mockRejectedValue(new DiscordApiError(403, 'chan', '{}'));

    await expect(service.submitAndPost(GUILD, MEMBER, INPUT)).resolves.toEqual({
      posted: false,
      pov: POV,
      reason: 'DISCORD_FAILED',
    });
  });

  it('keeps the POV and reports DISCORD_FAILED when the channel lookup throws', async () => {
    const { service, channels, rest } = build();
    channels.find.mockRejectedValue(new Error('db down'));

    await expect(service.submitAndPost(GUILD, MEMBER, INPUT)).resolves.toEqual({
      posted: false,
      pov: POV,
      reason: 'DISCORD_FAILED',
    });
    expect(rest.postMessage).not.toHaveBeenCalled();
  });

  it('posts nothing when the submit is refused (member left the guild)', async () => {
    const { service, povs, channels, rest } = build();
    povs.submit.mockRejectedValue(new ForbiddenException('x'));

    await expect(service.submitAndPost(GUILD, MEMBER, INPUT)).rejects.toThrow(
      ForbiddenException,
    );
    expect(channels.find).not.toHaveBeenCalled();
    expect(rest.postMessage).not.toHaveBeenCalled();
  });
});

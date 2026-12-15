import { ForbiddenException } from '@nestjs/common';
import { GuildRole } from '@guild/shared/enums';
import type { PovInsight } from '@guild/shared/schemas';

import { vn } from '../../../__tests__/vn-date';
import type { CommandDeps } from '../commands/command.types';
import {
  MAX_EMBED_DESCRIPTION_LENGTH,
  MESSAGE_FLAG,
} from '../discord.constants';
import { buildPovInsightMessage, povInsightReply } from '../pov-insight-reply';

const INSIGHT: PovInsight = {
  povId: 'p1',
  lines: [
    {
      viewerName: 'Bình',
      views: 3,
      lastViewedAt: vn('2026-12-14T21:05').toISOString(),
    },
    {
      viewerName: 'An',
      views: 1,
      lastViewedAt: vn('2026-12-14T20:00').toISOString(),
    },
  ],
};

/**
 * Deps holding only what the Insight reply reads.
 * @param resolved - What ActorResolver.resolve returns
 * @param insight - The PovService.insight stub
 * @returns The deps
 */
function deps(resolved: unknown, insight: jest.Mock): CommandDeps {
  return {
    actors: { resolve: jest.fn().mockResolvedValue(resolved) },
    povs: { insight },
  } as unknown as CommandDeps;
}

describe('buildPovInsightMessage', () => {
  it('writes one line per viewer with count and last view in Vietnam time', () => {
    const [embed] = buildPovInsightMessage(INSIGHT).embeds ?? [];

    expect(embed.description).toBe(
      [
        'Bình - 3 lần - gần nhất 14/12 21:05',
        'An - 1 lần - gần nhất 14/12 20:00',
      ].join('\n'),
    );
  });

  it('says so, with no embed, when nobody viewed the POV', () => {
    const message = buildPovInsightMessage({ povId: 'p1', lines: [] });

    expect(message.content).toBe('Chưa có ai xem POV này.');
    expect(message.embeds).toBeUndefined();
  });

  it('trims a long list to one embed and counts the viewers left out', () => {
    const lines = Array.from({ length: 400 }, (_unused, index) => ({
      viewerName: `Thành viên số ${index}`,
      views: 1,
      lastViewedAt: vn('2026-12-14T20:00').toISOString(),
    }));

    const [embed] = buildPovInsightMessage({ povId: 'p1', lines }).embeds ?? [];

    expect(embed.description?.length).toBeLessThanOrEqual(
      MAX_EMBED_DESCRIPTION_LENGTH,
    );
    expect(embed.description).toMatch(/\.\.\. và \d+ người xem khác$/);
    expect(embed.description).toContain('Thành viên số 0');
  });
});

describe('povInsightReply', () => {
  const resolved = {
    actor: { role: GuildRole.MEMBER },
    character: { id: 'meo' },
  };

  it('answers the submitter privately with the viewer list', async () => {
    const insight = jest.fn().mockResolvedValue(INSIGHT);

    const reply = await povInsightReply('111', 'p1', deps(resolved, insight));

    expect(insight).toHaveBeenCalledWith(
      { memberId: 'meo', role: GuildRole.MEMBER },
      'p1',
    );
    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
    expect(reply.data.embeds?.[0].description).toContain('Bình - 3 lần');
  });

  it('lets the service refusal through, for the router to word', async () => {
    const insight = jest
      .fn()
      .mockRejectedValue(new ForbiddenException('Không có quyền'));

    await expect(
      povInsightReply('111', 'p1', deps(resolved, insight)),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('tells a Discord account with no character that it is not linked', async () => {
    const insight = jest.fn();

    const reply = await povInsightReply('111', 'p1', deps(null, insight));

    expect(reply.data.content).toContain('chưa được gán nhân vật');
    expect(insight).not.toHaveBeenCalled();
  });
});

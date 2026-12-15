import { GuildClass } from '@guild/shared/enums';
import type { PovRow } from '@guild/shared/schemas';

import { POV_GUILD_WAR_COLOR, POV_SCRIM_COLOR } from '../discord.constants';
import { buildPovMessage } from '../pov-message';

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

const build = (pov: PovRow, isGuildWar = true) =>
  buildPovMessage({
    pov,
    isGuildWar,
    matchLabel: 'GW 13/12 · trận 2',
    webOrigin: 'https://web.test',
  });

describe('buildPovMessage', () => {
  it('titles the embed with the submitter and lists class, team and match', () => {
    const [embed] = build(POV).embeds ?? [];

    expect(embed.title).toBe('Mèo Béo');
    expect(embed.fields).toEqual([
      expect.objectContaining({ name: 'Class', value: 'Thần Tương' }),
      expect.objectContaining({ name: 'Team', value: 'Hổ' }),
      expect.objectContaining({ name: 'Trận', value: 'GW 13/12 · trận 2' }),
    ]);
  });

  it('says "Ngoài đội hình" when the member had no team', () => {
    const [embed] =
      build({ ...POV, teamNumber: null, teamName: null }).embeds ?? [];

    expect(embed.fields?.[1]).toEqual(
      expect.objectContaining({ name: 'Team', value: 'Ngoài đội hình' }),
    );
  });

  it('colours a guild war and a scrim differently', () => {
    const war = build(POV, true).embeds?.[0].color;
    const scrim = build(POV, false).embeds?.[0].color;

    expect(war).toBe(POV_GUILD_WAR_COLOR);
    expect(scrim).toBe(POV_SCRIM_COLOR);
    expect(war).not.toBe(scrim);
  });

  it('carries a link button to the POV page and never the submitted link', () => {
    const [row] = build(POV).components ?? [];

    expect(row.components).toEqual([
      expect.objectContaining({
        label: '▶️ Xem POV',
        url: 'https://web.test/pov/pov1',
      }),
      expect.anything(),
    ]);
  });

  it('carries an Insight button that names the POV', () => {
    const [row] = build(POV).components ?? [];

    expect(row.components[1]).toEqual(
      expect.objectContaining({ custom_id: 'pov:insight:pov1' }),
    );
  });

  it('pings nobody', () => {
    expect(build(POV).allowed_mentions).toEqual({ parse: [] });
  });
});

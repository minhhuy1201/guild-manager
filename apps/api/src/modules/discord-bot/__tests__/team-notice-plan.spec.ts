import { guestOccupantId } from '@guild/shared/lib';

import { placementsOf, type MemberRow } from '../team-notice-plan';

const MEMBER: MemberRow = { id: 'char-1', name: 'Mèo', discordId: 'd-1' };

describe('placementsOf', () => {
  it('bỏ qua ô có Khách, chỉ trả Member', () => {
    const placements = placementsOf(
      [
        {
          slots: {
            'team-1-pos-1': guestOccupantId('g-1'),
            'team-1-pos-2': MEMBER.id,
          },
          notes: {},
        },
      ],
      new Map([[MEMBER.id, MEMBER]]),
    );

    expect(placements).toEqual([
      { member: MEMBER, matchIndex: 1, team: 1, position: 2 },
    ]);
  });

  it('Khách không bao giờ được tra trong roster', () => {
    const roster = new Map([[MEMBER.id, MEMBER]]);
    const get = jest.spyOn(roster, 'get');

    placementsOf(
      [{ slots: { 'team-1-pos-1': guestOccupantId('g-1') }, notes: {} }],
      roster,
    );

    expect(get).not.toHaveBeenCalled();
  });
});

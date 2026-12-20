import {
  GUEST_OCCUPANT_PREFIX,
  guestOccupantId,
  occupantOf,
  tryOccupantOf,
} from '@guild/shared/lib';

describe('occupant id của ô đội hình', () => {
  it('mã hoá Khách bằng tiền tố guest:', () => {
    expect(GUEST_OCCUPANT_PREFIX).toBe('guest:');
    expect(guestOccupantId('g-1')).toBe('guest:g-1');
  });

  it('đọc ngược occupant id của Khách', () => {
    expect(occupantOf(guestOccupantId('g-1'))).toEqual({
      kind: 'guest',
      guestId: 'g-1',
    });
  });

  it('id không có tiền tố là Member', () => {
    expect(occupantOf('char-1')).toEqual({
      kind: 'member',
      characterId: 'char-1',
    });
  });

  it('từ chối guest: không kèm id', () => {
    expect(() => occupantOf('guest:')).toThrow();
  });
});

describe('tryOccupantOf', () => {
  it('returns null for a guest prefix with no id', () => {
    expect(tryOccupantOf('guest:')).toBeNull();
  });

  it('parses a member and a guest like occupantOf', () => {
    expect(tryOccupantOf('meo-beo-k7ma3x')).toEqual({
      kind: 'member',
      characterId: 'meo-beo-k7ma3x',
    });
    expect(tryOccupantOf('guest:g1')).toEqual({ kind: 'guest', guestId: 'g1' });
  });
});

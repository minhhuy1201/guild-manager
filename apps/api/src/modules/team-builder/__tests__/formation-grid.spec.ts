import type { MatchFormation } from '@guild/shared/schemas';

import { decodeMatch, encodeMatch } from '../formation-grid';

/**
 * Sort rows by slotId so comparisons do not depend on Set iteration order.
 * @param rows - Rows to sort
 * @returns A copy sorted by ascending slotId
 */
function bySlotId<T extends { slotId: string }>(rows: T[]): T[] {
  return [...rows].sort((left, right) =>
    left.slotId.localeCompare(right.slotId),
  );
}

describe('encodeMatch', () => {
  it('ô chỉ có ghi chú vẫn thành một hàng, characterId null', () => {
    const rows = encodeMatch({
      slots: {},
      notes: { 'team-1-pos-4': 'chừa cho X' },
    });

    expect(rows).toEqual([
      {
        slotId: 'team-1-pos-4',
        characterId: null,
        guestId: null,
        note: 'chừa cho X',
      },
    ]);
  });

  it('ô vừa có người vừa có ghi chú chỉ tạo một hàng', () => {
    const rows = encodeMatch({
      slots: { 'team-1-pos-1': 'char-1' },
      notes: { 'team-1-pos-1': 'giữ buồng' },
    });

    expect(rows).toEqual([
      {
        slotId: 'team-1-pos-1',
        characterId: 'char-1',
        guestId: null,
        note: 'giữ buồng',
      },
    ]);
  });

  it('ô có người mà không ghi chú thì note null', () => {
    const rows = encodeMatch({
      slots: { 'team-1-pos-1': 'char-1' },
      notes: {},
    });

    expect(rows).toEqual([
      {
        slotId: 'team-1-pos-1',
        characterId: 'char-1',
        guestId: null,
        note: null,
      },
    ]);
  });

  it('trận rỗng không sinh hàng nào', () => {
    expect(encodeMatch({ slots: {}, notes: {} })).toEqual([]);
  });
});

describe('encodeMatch với Khách', () => {
  it('occupant Khách ghi vào guestId, characterId null', () => {
    const rows = encodeMatch({
      slots: { 'team-1-pos-1': 'guest:g-1' },
      notes: { 'team-1-pos-1': 'mượn' },
    });

    expect(rows).toEqual([
      {
        slotId: 'team-1-pos-1',
        characterId: null,
        guestId: 'g-1',
        note: 'mượn',
      },
    ]);
  });
});

describe('decodeMatch', () => {
  it('hàng có guestId đọc thành occupant guest:<id>', () => {
    const match = decodeMatch([
      { slotId: 'team-1-pos-1', characterId: null, guestId: 'g-1', note: null },
    ]);

    expect(match).toEqual({
      slots: { 'team-1-pos-1': 'guest:g-1' },
      notes: {},
    });
  });

  it('hàng chỉ có ghi chú không lọt vào slots', () => {
    const match = decodeMatch([
      {
        slotId: 'team-1-pos-4',
        characterId: null,
        guestId: null,
        note: 'chừa cho X',
      },
    ]);

    expect(match.slots).not.toHaveProperty('team-1-pos-4');
    expect(match.notes).toEqual({ 'team-1-pos-4': 'chừa cho X' });
  });

  it('không có hàng nào cho đội hình rỗng, không phải undefined', () => {
    expect(decodeMatch([])).toEqual({ slots: {}, notes: {} });
  });

  it('bỏ qua field thừa của hàng đọc từ database', () => {
    // A Prisma row also carries matchId; the codec reads only the three columns it cares about.
    const row = {
      slotId: 'team-1-pos-1',
      characterId: 'char-1',
      guestId: null,
      note: null,
      matchId: 'match-1',
    };

    const match = decodeMatch([row]);

    expect(match).toEqual({ slots: { 'team-1-pos-1': 'char-1' }, notes: {} });
  });
});

describe('round-trip encode → decode', () => {
  const cases: [string, MatchFormation][] = [
    // The first case is exactly the one the key-set union exists to rescue.
    [
      'ô chỉ có ghi chú',
      { slots: {}, notes: { 'team-1-pos-4': 'chừa cho X' } },
    ],
    ['ô chỉ có người', { slots: { 'team-1-pos-1': 'char-1' }, notes: {} }],
    [
      'ô có cả hai',
      {
        slots: { 'team-1-pos-1': 'char-1' },
        notes: { 'team-1-pos-1': 'giữ buồng' },
      },
    ],
    [
      'lưới trộn cả ba loại ô',
      {
        slots: { 'team-1-pos-1': 'char-1', 'team-2-pos-3': 'char-2' },
        notes: { 'team-1-pos-1': 'giữ buồng', 'team-1-pos-4': 'chừa cho X' },
      },
    ],
    ['trận rỗng', { slots: {}, notes: {} }],
    [
      'lưới có cả Member và Khách',
      {
        slots: { 'team-1-pos-1': 'char-1', 'team-1-pos-2': 'guest:g-1' },
        notes: { 'team-1-pos-2': 'mượn bang bạn' },
      },
    ],
  ];

  it.each(cases)('%s', (_name, match) => {
    expect(decodeMatch(encodeMatch(match))).toEqual(match);
  });
});

describe('round-trip decode → encode', () => {
  it('các hàng đọc lên rồi ghi lại giữ nguyên nội dung', () => {
    const rows = [
      {
        slotId: 'team-1-pos-1',
        characterId: 'char-1',
        guestId: null,
        note: 'giữ buồng',
      },
      {
        slotId: 'team-1-pos-4',
        characterId: null,
        guestId: null,
        note: 'chừa cho X',
      },
      {
        slotId: 'team-2-pos-3',
        characterId: 'char-2',
        guestId: null,
        note: null,
      },
    ];

    expect(bySlotId(encodeMatch(decodeMatch(rows)))).toEqual(bySlotId(rows));
  });
});

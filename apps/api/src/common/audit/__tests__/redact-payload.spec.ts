import {
  MAX_ARRAY_ITEMS,
  MAX_STRING_LENGTH,
  REDACTED,
  redactPayload,
} from '../redact-payload';

describe('redactPayload', () => {
  it('không giữ gì khi body rỗng hoặc không có', () => {
    expect(redactPayload(undefined)).toBeUndefined();
    expect(redactPayload(null)).toBeUndefined();
    expect(redactPayload({})).toBeUndefined();
  });

  it('giữ nguyên dữ liệu thường', () => {
    expect(redactPayload({ name: 'Mèo', role: 'MANAGER' })).toEqual({
      name: 'Mèo',
      role: 'MANAGER',
    });
  });

  it.each(['token', 'accessToken', 'password', 'Authorization', 'secret'])(
    'xoá giá trị của khoá %s, kể cả khi lồng sâu',
    (key) => {
      expect(redactPayload({ outer: { [key]: 'abc' } })).toEqual({
        outer: { [key]: REDACTED },
      });
    },
  );

  it('cắt chuỗi dài và danh sách dài', () => {
    const result = redactPayload({
      image: 'x'.repeat(MAX_STRING_LENGTH + 50),
      list: Array.from({ length: MAX_ARRAY_ITEMS + 3 }, (_, i) => i),
    }) as { image: string; list: unknown[] };

    expect(result.image).toContain('[+50]');
    expect(result.list).toHaveLength(MAX_ARRAY_ITEMS + 1);
    expect(result.list.at(-1)).toBe('[+3 items]');
  });

  it('thay body quá lớn bằng tên các khoá', () => {
    const big = Object.fromEntries(
      Array.from({ length: 60 }, (_, i) => [`key${i}`, 'y'.repeat(190)]),
    );
    const result = redactPayload(big) as { truncated: boolean; keys: string[] };

    expect(result.truncated).toBe(true);
    expect(result.keys).toHaveLength(60);
  });
});

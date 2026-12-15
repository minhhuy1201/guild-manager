import { povSubmitSchema } from '@guild/shared/schemas';

/**
 * A submission with one field changed.
 * @param overrides - Fields to change
 * @returns The raw body
 */
function body(overrides: Record<string, unknown> = {}) {
  return {
    sessionId: 'gw-2026-12-07',
    matchIndex: 1,
    url: 'https://youtu.be/dQw4w9WgXcQ',
    ...overrides,
  };
}

describe('povSubmitSchema', () => {
  it.each([
    ['https', 'https://drive.google.com/file/d/abc/view'],
    ['http', 'http://example.com/pov.mp4'],
  ])('nhận mọi link %s', (_name, url) => {
    expect(povSubmitSchema.safeParse(body({ url })).success).toBe(true);
  });

  it.each([
    ['giao thức khác', 'ftp://example.com/pov.mp4'],
    ['javascript', 'javascript:alert(1)'],
    ['không phải URL', 'xem ở kênh POV'],
  ])('từ chối link %s', (_name, url) => {
    expect(povSubmitSchema.safeParse(body({ url })).success).toBe(false);
  });

  it.each([0, 3, 1.5])('từ chối số trận %s', (matchIndex) => {
    expect(povSubmitSchema.safeParse(body({ matchIndex })).success).toBe(false);
  });
});

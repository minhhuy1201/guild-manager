import { formatPovMatchLabel, youtubeEmbedUrl } from '@guild/shared/lib';

import { vn } from './vn-date';

const EMBED = 'https://www.youtube.com/embed/dQw4w9WgXcQ';

describe('youtubeEmbedUrl', () => {
  it.each([
    ['youtube.com/watch', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
    [
      'watch kèm tham số khác',
      'https://youtube.com/watch?list=PL1&v=dQw4w9WgXcQ&t=42s',
    ],
    ['bản mobile', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ'],
    ['http', 'http://www.youtube.com/watch?v=dQw4w9WgXcQ'],
    ['youtu.be', 'https://youtu.be/dQw4w9WgXcQ?si=abc'],
    ['youtube.com/shorts', 'https://www.youtube.com/shorts/dQw4w9WgXcQ'],
    ['host viết hoa', 'https://WWW.YouTube.com/watch?v=dQw4w9WgXcQ'],
  ])('dựng URL embed cho link %s', (_name, link) => {
    expect(youtubeEmbedUrl(link)).toBe(EMBED);
  });

  it.each([
    ['link Drive', 'https://drive.google.com/file/d/abc/view'],
    ['trang kênh YouTube', 'https://www.youtube.com/@guild'],
    ['watch thiếu v', 'https://www.youtube.com/watch'],
    ['id sai độ dài', 'https://youtu.be/short'],
    ['youtu.be không có id', 'https://youtu.be/'],
    ['host giả mạo', 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ'],
    ['giao thức khác http(s)', 'ftp://youtube.com/watch?v=dQw4w9WgXcQ'],
    ['không phải URL', 'xem POV ở đây'],
  ])('trả null cho %s', (_name, link) => {
    expect(youtubeEmbedUrl(link)).toBeNull();
  });
});

describe('formatPovMatchLabel', () => {
  it('ghi GW kèm ngày theo giờ Việt Nam cho Bang Chiến', () => {
    expect(
      formatPovMatchLabel(
        { dateTime: vn('2026-12-13T00:30'), isGuildWar: true, matchCount: 2 },
        2,
      ),
    ).toBe('GW 13/12 · trận 2');
  });

  it('bỏ số trận khi ngày đó chỉ đánh một trận', () => {
    expect(
      formatPovMatchLabel(
        { dateTime: vn('2026-12-13T00:30'), isGuildWar: true, matchCount: 1 },
        1,
      ),
    ).toBe('GW 13/12');
  });

  it('ghi Scrim cho ngày đánh không phải Bang Chiến', () => {
    expect(
      formatPovMatchLabel(
        { dateTime: vn('2026-12-10T20:30'), isGuildWar: false, matchCount: 2 },
        1,
      ),
    ).toBe('Scrim 10/12 · trận 1');
  });
});

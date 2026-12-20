import {
  formatDeadlineLabel,
  formatSessionLabel,
  getActiveWeek,
  getEditableWeeks,
  guildWarDateTime,
  guildWarMatchCount,
  guildWarSessionId,
  canReopenAttendance,
  closingMoment,
  isAttendanceClosed,
  isDueForReminder,
  isReminderDay,
  isSameWeek,
  isSessionLocked,
  parseWeekStart,
  weekStartOf,
} from '../session-schedule';
import { vn } from '../../../__tests__/vn-date';

describe('session-schedule', () => {
  // Wednesday 2026-07-22 12:00 VN → the attendance week holding the Saturday 2026-07-25 Guild War.
  const wednesday = vn('2026-07-22T12:00');

  describe('ranh giới tuần', () => {
    it('tuần chạy từ Thứ 2 00:00 đến Thứ 7 23:59 (giờ VN)', () => {
      const week = getActiveWeek(wednesday);

      expect(week.weekStart.toISOString()).toBe(
        vn('2026-07-20T00:00').toISOString(),
      );
      expect(week.weekEnd.toISOString()).toBe(
        vn('2026-07-25T23:59').toISOString(),
      );
    });

    it('trước 22:00 Thứ 7 vẫn là tuần hiện tại', () => {
      expect(
        getActiveWeek(vn('2026-07-25T21:59')).weekStart.toISOString(),
      ).toBe(vn('2026-07-20T00:00').toISOString());
    });

    it('sau 22:00 Thứ 7 thì mở sang tuần kế tiếp', () => {
      expect(
        getActiveWeek(vn('2026-07-25T22:00')).weekStart.toISOString(),
      ).toBe(vn('2026-07-27T00:00').toISOString());
    });
  });

  describe('getEditableWeeks', () => {
    it('trả về đúng tuần đang mở và tuần kế tiếp', () => {
      const weeks = getEditableWeeks(wednesday);

      expect(weeks).toHaveLength(2);
      expect(weeks[0].weekStart.toISOString()).toBe(
        vn('2026-07-20T00:00').toISOString(),
      );
      expect(weeks[1].weekStart.toISOString()).toBe(
        vn('2026-07-27T00:00').toISOString(),
      );
    });
  });

  describe('weekStartOf', () => {
    it('quy mọi ngày trong tuần về Thứ 2 00:00 giờ VN', () => {
      expect(weekStartOf(vn('2026-07-20T00:00')).toISOString()).toBe(
        vn('2026-07-20T00:00').toISOString(),
      );
      expect(weekStartOf(vn('2026-07-25T20:00')).toISOString()).toBe(
        vn('2026-07-20T00:00').toISOString(),
      );
      expect(weekStartOf(vn('2026-07-26T23:59')).toISOString()).toBe(
        vn('2026-07-20T00:00').toISOString(),
      );
    });

    it('Chủ nhật thuộc tuần bắt đầu từ Thứ 2 sáu ngày trước', () => {
      expect(weekStartOf(vn('2026-07-26T00:00')).toISOString()).toBe(
        vn('2026-07-20T00:00').toISOString(),
      );
    });
  });

  describe('Guild War', () => {
    it('diễn ra 20:00 Thứ 7 của tuần', () => {
      expect(guildWarDateTime(vn('2026-07-20T00:00')).toISOString()).toBe(
        vn('2026-07-25T20:00').toISOString(),
      );
    });

    it('có id tất định theo bang và ngày Thứ 2 của tuần', () => {
      expect(guildWarSessionId('giang-ho', vn('2026-07-20T00:00'))).toBe(
        'gw-giang-ho-2026-07-20',
      );
    });

    it('mỗi bang có Bang Chiến riêng trong cùng một tuần', () => {
      const week = vn('2026-07-20T00:00');

      expect(guildWarSessionId('lon-ton', week)).toBe('gw-lon-ton-2026-07-20');
      expect(guildWarSessionId('lon-ton', week)).not.toBe(
        guildWarSessionId('giang-ho', week),
      );
    });

    it('tuần vắt qua mốc đổi tháng vẫn lấy ngày của Thứ 2', () => {
      expect(guildWarSessionId('giang-ho', vn('2026-11-30T00:00'))).toBe(
        'gw-giang-ho-2026-11-30',
      );
    });

    it('tuần vắt qua mốc đổi năm vẫn lấy ngày của Thứ 2', () => {
      expect(guildWarSessionId('giang-ho', vn('2026-12-28T00:00'))).toBe(
        'gw-giang-ho-2026-12-28',
      );
      expect(guildWarSessionId('lon-ton', vn('2027-01-04T00:00'))).toBe(
        'gw-lon-ton-2027-01-04',
      );
    });
  });

  describe('formatSessionLabel', () => {
    it('trận thường hiện thứ và giờ đánh', () => {
      expect(formatSessionLabel(vn('2026-07-21T20:30'), false)).toBe(
        'Thứ 3 · 20:30',
      );
      expect(formatSessionLabel(vn('2026-07-26T09:05'), false)).toBe(
        'Chủ nhật · 09:05',
      );
    });

    it('Guild War hiện thứ, giờ đánh và chữ Bang Chiến', () => {
      expect(formatSessionLabel(vn('2026-07-25T20:00'), true)).toBe(
        'Thứ 7 · 20:00 · Bang Chiến',
      );
    });
  });

  describe('isSameWeek', () => {
    it('cùng mốc thì cùng tuần', () => {
      expect(
        isSameWeek(weekStartOf(vn('2026-07-20T00:00')), weekStartOf(wednesday)),
      ).toBe(true);
    });

    it('hai tuần kề nhau thì khác tuần', () => {
      expect(
        isSameWeek(weekStartOf(wednesday), weekStartOf(vn('2026-07-27T09:00'))),
      ).toBe(false);
    });

    it('cùng mốc viết bằng hai múi giờ khác nhau vẫn cùng tuần', () => {
      // The case the old string comparison got wrong: same instant, two different strings.
      const asOffset = weekStartOf(new Date('2026-07-20T00:00:00+07:00'));
      const asUtc = weekStartOf(new Date('2026-07-19T17:00:00.000Z'));

      expect(isSameWeek(asOffset, asUtc)).toBe(true);
    });
  });

  describe('parseWeekStart', () => {
    it('bỏ trống thì lấy tuần đang mở', () => {
      expect(parseWeekStart(undefined, wednesday).toISOString()).toBe(
        vn('2026-07-20T00:00').toISOString(),
      );
    });

    // A malformed string is a programming error, not a user error: `weekStartQuerySchema` blocks it
    // at the HTTP boundary (week-start-query.spec.ts), so this layer only throws a plain error and
    // does not build a 400 response.
    it('chuỗi không phải mốc thời gian thì ném RangeError', () => {
      expect(() => parseWeekStart('xyz', wednesday)).toThrow(RangeError);
    });

    it('mốc giữa tuần quy về Thứ 2 của tuần chứa nó', () => {
      expect(
        parseWeekStart(
          vn('2026-07-22T12:00').toISOString(),
          wednesday,
        ).toISOString(),
      ).toBe(vn('2026-07-20T00:00').toISOString());
    });

    it('Chủ nhật vẫn thuộc tuần bắt đầu từ Thứ 2 trước đó', () => {
      expect(
        parseWeekStart(
          vn('2026-07-26T23:00').toISOString(),
          wednesday,
        ).toISOString(),
      ).toBe(vn('2026-07-20T00:00').toISOString());
    });

    it('cùng một mốc gửi bằng +07:00 và bằng Z cho cùng kết quả', () => {
      const asOffset = parseWeekStart('2026-07-20T00:00:00+07:00', wednesday);
      const asUtc = parseWeekStart('2026-07-19T17:00:00.000Z', wednesday);

      expect(isSameWeek(asOffset, asUtc)).toBe(true);
    });
  });

  describe('closingMoment', () => {
    const deadline = vn('2026-07-23T17:00');

    it('là deadline khi chưa ai gửi đội hình', () => {
      expect(closingMoment(deadline, null)).toEqual(deadline);
    });

    it('là lúc gửi đội hình khi admin đã gửi, dù sớm hơn deadline', () => {
      const announcedAt = vn('2026-07-23T09:00');

      expect(closingMoment(deadline, announcedAt)).toEqual(announcedAt);
    });
  });

  describe('isAttendanceClosed', () => {
    const deadline = vn('2026-07-23T17:00');

    it('đúng mốc deadline thì vẫn còn hạn, sau đó thì khoá', () => {
      expect(isAttendanceClosed(deadline, null, deadline)).toBe(false);
      expect(isAttendanceClosed(deadline, null, vn('2026-07-23T17:01'))).toBe(
        true,
      );
    });

    it('đã gửi đội hình thì khoá dù hạn còn xa', () => {
      const announcedAt = vn('2026-07-23T09:00');

      expect(
        isAttendanceClosed(deadline, announcedAt, vn('2026-07-23T09:01')),
      ).toBe(true);
    });
  });

  describe('canReopenAttendance', () => {
    const deadline = vn('2026-07-23T17:00');
    const announcedAt = vn('2026-07-23T09:00');

    it('đã gửi đội hình và hạn còn thì mở lại được', () => {
      expect(
        canReopenAttendance(deadline, announcedAt, vn('2026-07-23T10:00')),
      ).toBe(true);
    });

    it('chưa gửi đội hình thì không có gì để mở', () => {
      expect(canReopenAttendance(deadline, null, vn('2026-07-23T10:00'))).toBe(
        false,
      );
    });

    it('hạn đã qua thì mở lại cũng vẫn khoá', () => {
      expect(
        canReopenAttendance(deadline, announcedAt, vn('2026-07-23T17:01')),
      ).toBe(false);
    });
  });

  describe('isSessionLocked', () => {
    const dateTime = vn('2026-07-23T20:30');

    it('trước giờ đánh thì chưa khoá', () => {
      expect(isSessionLocked(dateTime, vn('2026-07-23T20:29'))).toBe(false);
    });

    it('đúng giờ đánh vẫn chưa khoá', () => {
      expect(isSessionLocked(dateTime, new Date(dateTime))).toBe(false);
    });

    it('sau giờ đánh thì khoá', () => {
      expect(isSessionLocked(dateTime, vn('2026-07-23T20:31'))).toBe(true);
    });

    it('khoá theo giờ đánh, không theo hạn điểm danh', () => {
      // The deadline sits before the battle time: past the attendance deadline but before the
      // battle, the formation is still editable.
      const deadline = vn('2026-07-23T17:00');
      const afterDeadline = vn('2026-07-23T18:00');

      expect(isAttendanceClosed(deadline, null, afterDeadline)).toBe(true);
      expect(isSessionLocked(dateTime, afterDeadline)).toBe(false);
    });
  });

  describe('số trận của Bang Chiến xen kẽ theo tuần', () => {
    // The anchor is Monday 2026-08-31 - that week has 2 matches, then it alternates: one week with
    // 1 match, the next with 2.
    it('tuần mốc đánh 2 trận', () => {
      expect(guildWarMatchCount(vn('2026-08-31T00:00'))).toBe(2);
    });

    it('tuần kế tiếp đánh 1 trận', () => {
      expect(guildWarMatchCount(vn('2026-09-07T00:00'))).toBe(1);
    });

    it('hai tuần sau mốc quay lại 2 trận', () => {
      expect(guildWarMatchCount(vn('2026-09-14T00:00'))).toBe(2);
    });

    it('tuần ngay trước mốc đánh 1 trận', () => {
      expect(guildWarMatchCount(vn('2026-08-24T00:00'))).toBe(1);
    });

    it('hai tuần trước mốc đánh 2 trận', () => {
      expect(guildWarMatchCount(vn('2026-08-17T00:00'))).toBe(2);
    });

    // 2026-01-05 sits exactly 34 weeks before the anchor - an even number, and a NEGATIVE one. This
    // is the case that is easy to get wrong: `%` in JavaScript keeps the sign of the dividend.
    it('tuần quá khứ xa vẫn tính chẵn/lẻ đúng dù số tuần lệch là số âm', () => {
      expect(guildWarMatchCount(vn('2026-01-05T00:00'))).toBe(2);
      expect(guildWarMatchCount(vn('2026-01-12T00:00'))).toBe(1);
    });
  });

  describe('ngày nhắc điểm danh', () => {
    // The Bang Chiến on Saturday 05/09 closes at 12:00 on Friday 04/09 -> the nudge goes out at
    // 09:00 that Friday.
    const guildWarDeadline = vn('2026-09-04T12:00');

    it('hạn từ 12:00 trở đi được nhắc sáng cùng ngày', () => {
      expect(isReminderDay(guildWarDeadline, vn('2026-09-04T09:00'))).toBe(
        true,
      );
    });

    it('cron trễ tới 09:59 vẫn cho cùng kết quả', () => {
      expect(isReminderDay(guildWarDeadline, vn('2026-09-04T09:59'))).toBe(
        true,
      );
    });

    it('hạn 12:00 ngày mai thì hôm nay chưa nhắc', () => {
      expect(isReminderDay(guildWarDeadline, vn('2026-09-03T09:00'))).toBe(
        false,
      );
    });

    it('hạn 11:59 ngày mai được nhắc sáng hôm nay', () => {
      expect(
        isReminderDay(vn('2026-09-05T11:59'), vn('2026-09-04T09:00')),
      ).toBe(true);
    });

    it('hạn 11:59 hôm nay không nhắc lại, vì đã nhắc hôm qua', () => {
      expect(
        isReminderDay(vn('2026-09-04T11:59'), vn('2026-09-04T09:00')),
      ).toBe(false);
    });

    it('hạn đúng trần 10:00 ngày đánh được nhắc hôm trước', () => {
      const cap = vn('2026-09-10T10:00');

      expect(isReminderDay(cap, vn('2026-09-09T09:00'))).toBe(true);
      expect(isReminderDay(cap, vn('2026-09-10T09:00'))).toBe(false);
    });

    it('sai sau khi đã quá hạn', () => {
      expect(isReminderDay(guildWarDeadline, vn('2026-09-05T09:00'))).toBe(
        false,
      );
    });

    it('so theo ngày dương lịch VN, không theo khoảng 24 giờ', () => {
      // Less than 24 hours apart, yet still "tomorrow" on the Vietnamese calendar.
      expect(
        isReminderDay(vn('2026-09-03T01:00'), vn('2026-09-02T23:30')),
      ).toBe(true);
    });

    it('nửa đêm giờ VN cắt sang ngày mới, không phải nửa đêm UTC', () => {
      // 2026-09-02T23:30+07:00 is 16:30 UTC the same day. Compared in UTC, "tomorrow" would come
      // out as 03/09 and this case would slip through.
      expect(
        isReminderDay(vn('2026-09-04T09:00'), vn('2026-09-02T23:30')),
      ).toBe(false);
    });
  });

  describe('trận thuộc lượt nhắc theo phạm vi', () => {
    // The Bang Chiến on Saturday 05/09 closes at 12:00 on Friday 04/09 -> the nudge day is that
    // Friday morning.
    const guildWarDeadline = vn('2026-09-04T12:00');
    const mondayMorning = vn('2026-08-31T09:00');

    it('phạm vi hôm nay theo đúng ngày nhắc', () => {
      expect(
        isDueForReminder(
          guildWarDeadline,
          false,
          vn('2026-09-04T09:00'),
          'today',
        ),
      ).toBe(true);
      expect(
        isDueForReminder(guildWarDeadline, false, mondayMorning, 'today'),
      ).toBe(false);
    });

    it('phạm vi cả tuần nhắc được cả hạn còn chưa tới ngày nhắc', () => {
      expect(
        isDueForReminder(guildWarDeadline, false, mondayMorning, 'week'),
      ).toBe(true);
    });

    it('hạn đã qua thì không phạm vi nào nhắc', () => {
      // 14:00 on Friday 04/09 - still the nudge day for the 12:00 deadline, but the deadline has
      // closed.
      const afternoon = vn('2026-09-04T14:00');

      expect(
        isDueForReminder(guildWarDeadline, false, afternoon, 'today'),
      ).toBe(false);
      expect(isDueForReminder(guildWarDeadline, false, afternoon, 'week')).toBe(
        false,
      );
    });

    it('ngày đã khoá điểm danh thì không phạm vi nào nhắc', () => {
      // The right nudge day with the deadline still open, but the line-up has gone to Discord.
      const reminderMorning = vn('2026-09-04T09:00');

      expect(
        isDueForReminder(guildWarDeadline, true, reminderMorning, 'today'),
      ).toBe(false);
      expect(
        isDueForReminder(guildWarDeadline, true, mondayMorning, 'week'),
      ).toBe(false);
    });
  });

  describe('nhãn hạn chót', () => {
    it('dựng giờ, thứ và ngày của hạn chót', () => {
      expect(formatDeadlineLabel(vn('2026-09-03T17:00'))).toBe(
        '17:00 · Thứ 5 (03/09)',
      );
    });

    it('đệm số 0 cho giờ, phút, ngày và tháng một chữ số', () => {
      expect(formatDeadlineLabel(vn('2026-09-07T09:05'))).toBe(
        '09:05 · Thứ 2 (07/09)',
      );
    });
  });
});

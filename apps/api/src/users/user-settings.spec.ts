import { CONDUCT_PRESETS, inQuiet, normalizeSettings, settingsOf } from '@teacheros/shared';
import { noticeKind } from '../notifications/notifications.service';

describe('cài đặt cá nhân', () => {
  it('chưa đặt gì hoặc dữ liệu hỏng: dùng mặc định', () => {
    for (const p of [null, {}, [], { settings: 'x' }, { settings: { reasons: 'x', quiet: 1, muted: {}, hiddenNav: null } }]) {
      const s = settingsOf(p);
      expect(s).toMatchObject({ startPage: '/teacher', hiddenNav: [], helpOpen: true, muted: [], phoneToParents: false, quiet: { on: false } });
      expect(s.reasons).toHaveLength(CONDUCT_PRESETS.length);
    }
  });

  it('trang mở đầu chỉ nhận trang có trong danh sách', () => {
    expect(normalizeSettings({ startPage: '/teacher/lesson' }).startPage).toBe('/teacher/lesson');
    expect(normalizeSettings({ startPage: '//evil.example' }).startPage).toBe('/teacher');
  });

  it('không ẩn được trang chủ và trang cài đặt', () => {
    expect(normalizeSettings({ hiddenNav: ['/teacher', '/teacher/settings', '/teacher/ai', '/teacher/ai', '/admin', 3] }).hiddenNav).toEqual(['/teacher/ai']);
  });

  it('lý do: giữ thứ tự, bỏ dòng trống, trùng, 0 điểm, quá lớn; bỏ hết thì về mặc định', () => {
    const r = normalizeSettings({ reasons: [{ reason: ' Trực  nhật tốt ', points: 2 }, { reason: 'trực nhật tốt', points: 1 }, { reason: '', points: 1 }, { reason: 'A', points: 0 }, { reason: 'B', points: 21 }, { reason: 'C', points: -3 }] }).reasons;
    expect(r).toEqual([{ reason: 'Trực nhật tốt', points: 2 }, { reason: 'C', points: -3 }]);
    expect(normalizeSettings({ reasons: [] }).reasons).toHaveLength(CONDUCT_PRESETS.length);
  });

  it('giờ yên lặng qua đêm và trong ngày', () => {
    const night = { on: true, from: '21:00', to: '06:00' };
    expect(['21:00', '23:59', '00:00', '05:59'].every((t) => inQuiet(night, t))).toBe(true);
    expect(['06:00', '12:00', '20:59'].some((t) => inQuiet(night, t))).toBe(false);
    const noon = { on: true, from: '11:30', to: '13:00' };
    expect([inQuiet(noon, '12:00'), inQuiet(noon, '13:00'), inQuiet({ ...noon, on: false }, '12:00'), inQuiet({ on: true, from: '07:00', to: '07:00' }, '07:00')]).toEqual([true, false, false, false]);
  });

  it('phân loại thông báo; thông báo khác không tắt được', () => {
    expect(noticeKind('LESSON_UPCOMING')).toBe('LESSONS');
    expect(noticeKind('GRADING_PENDING')).toBe('GRADING');
    expect(noticeKind('SYSTEM', 'ask:1')).toBe('QUESTIONS');
    expect(noticeKind('SYSTEM', 'share:1')).toBe('SHARES');
    expect(noticeKind('SYSTEM')).toBeNull();
    expect(noticeKind('TEACHER_ANNOUNCEMENT')).toBeNull();
  });
});

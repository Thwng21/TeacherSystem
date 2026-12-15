import { autoTimes, BELL_PRESETS, bellOf, bellSessions, DEFAULT_BELL, DEFAULT_BELL_SCHEDULE, normalizeBellSchedule, periodCount, presetSchedule, validateBellSchedule } from '@teacheros/shared';

describe('Khung giờ thời khóa biểu', () => {
  it('mẫu mặc định khớp giờ chuông cũ (tiết đã xếp không lệch)', () => {
    expect(periodCount(DEFAULT_BELL)).toBe(10);
    for (let p = 1; p <= 10; p++) expect(bellOf(DEFAULT_BELL, p)).toEqual(DEFAULT_BELL_SCHEDULE[p]);
  });

  it('mọi mẫu đều hợp lệ; mẫu buổi tối và giảng viên có buổi tối', () => {
    for (const p of BELL_PRESETS) expect(validateBellSchedule(presetSchedule(p.key))).toEqual([]);
    const ev = presetSchedule('school-evening');
    expect(bellSessions(ev).map((s) => [s.label, s.periods])).toEqual([
      ['Buổi sáng', [1, 2, 3, 4, 5]],
      ['Buổi chiều', [6, 7, 8, 9, 10]],
      ['Buổi tối', [11, 12, 13]],
    ]);
    expect(bellOf(ev, 11)).toEqual({ start: '18:00', end: '18:45' });
    const uni = presetSchedule('university');
    expect(periodCount(uni)).toBe(14);
    expect(bellOf(uni, 1)).toEqual({ start: '07:00', end: '07:50' });
    expect(bellOf(uni, 3)).toEqual({ start: '08:50', end: '09:40' }); // nghỉ 10' sau tiết 2
    expect(presetSchedule('center').unit).toBe('Ca');
  });

  it('tự tính giờ: độ dài, giờ nghỉ, nghỉ dài', () => {
    expect(autoTimes('18:00', 3, 45, 5)).toEqual([
      { start: '18:00', end: '18:45' },
      { start: '18:50', end: '19:35' },
      { start: '19:40', end: '20:25' },
    ]);
    expect(autoTimes('07:00', 3, 50, 0, 1, 15)[1]).toEqual({ start: '08:05', end: '08:55' });
  });

  it('báo lỗi khung giờ sai; dữ liệu hỏng → khung mặc định', () => {
    const s = presetSchedule('school');
    expect(validateBellSchedule({ ...s, times: [{ start: '08:00', end: '07:00' }, ...s.times.slice(1)] })[0]).toMatch(/Tiết 1/);
    expect(validateBellSchedule({ ...s, sessions: [{ label: 'A', count: 16 }] })[0]).toMatch(/không hợp lệ|Tối đa/);
    expect(validateBellSchedule({ ...s, sessions: [...s.sessions, { label: 'Tối', count: 6 }] })[0]).toMatch(/Tối đa 15/);
    expect(validateBellSchedule({ ...s, times: s.times.slice(0, 5) })[0]).toMatch(/Thiếu giờ/);
    expect(validateBellSchedule({ ...s, times: [s.times[1], s.times[0], ...s.times.slice(2)] }).length).toBeGreaterThan(0);
    expect(normalizeBellSchedule(undefined)).toEqual(DEFAULT_BELL);
    expect(normalizeBellSchedule({ junk: 1 })).toEqual(DEFAULT_BELL);
    expect(bellOf(DEFAULT_BELL, 11)).toBeUndefined();
    // Buổi 0 tiết bị ẩn nhưng vẫn hợp lệ
    const hidden = { ...s, sessions: [s.sessions[0], { label: 'Buổi chiều', count: 0 }], times: s.times.slice(0, 5) };
    expect(validateBellSchedule(hidden)).toEqual([]);
    expect(bellSessions(hidden).length).toBe(1);
  });
});

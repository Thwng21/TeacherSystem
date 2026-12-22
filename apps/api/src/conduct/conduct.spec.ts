import { BADGES, badgeProgress, CONDUCT_PRESETS, conductTotals, mondayOf, rankBy } from '@teacheros/shared';

const e = (points: number, reason = 'x', date = '2026-12-21') => ({ points, reason, date });
const earned = (list: ReturnType<typeof e>[]) =>
  badgeProgress(list)
    .filter((b) => b.earned)
    .map((b) => b.key);

describe('Điểm nề nếp', () => {
  it('cộng dồn điểm cộng và điểm trừ', () => {
    expect(conductTotals([e(2), e(3), e(-1)])).toEqual({ total: 4, plus: 5, minus: 1, plusCount: 2, minusCount: 1 });
    expect(conductTotals([])).toEqual({ total: 0, plus: 0, minus: 0, plusCount: 0, minusCount: 0 });
  });

  it('thứ Hai của tuần, kể cả Chủ nhật và qua năm mới', () => {
    expect(mondayOf('2026-12-21')).toBe('2026-12-21');
    expect(mondayOf('2026-12-27')).toBe('2026-12-21');
    expect(mondayOf('2027-01-01')).toBe('2026-12-28');
  });

  it('bằng điểm thì cùng hạng', () => {
    const r = rankBy([{ n: 5 }, { n: 9 }, { n: 5 }, { n: 1 }], (x) => x.n);
    expect([...r].map(([x, k]) => [x.n, k])).toEqual([
      [9, 1],
      [5, 2],
      [5, 2],
      [1, 4],
    ]);
  });

  it('huy hiệu theo tổng điểm cộng; điểm trừ không làm mất huy hiệu đã đạt', () => {
    expect(earned([e(4)])).toEqual([]);
    expect(earned([e(5), e(-5)])).toEqual(['START']);
    expect(earned([e(20), e(20), e(10)])).toEqual(['START', 'STAR', 'GOLD']);
  });

  it('huy hiệu theo loại việc tốt và theo số tuần', () => {
    expect(earned(Array.from({ length: 5 }, () => e(1, 'phát biểu xây dựng bài')))).toContain('SPEAKER');
    expect(earned(['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22'].map((d) => e(1, 'x', d)))).toContain('STEADY');
    expect(earned(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'].map((d) => e(1, 'x', d)))).not.toContain('STEADY');
  });

  it('tiến độ không vượt mục tiêu, mã huy hiệu và lý do không trùng', () => {
    for (const b of badgeProgress([e(20), e(20), e(20)])) expect(b.value).toBeLessThanOrEqual(b.goal);
    expect(new Set(BADGES.map((b) => b.key)).size).toBe(BADGES.length);
    expect(new Set(CONDUCT_PRESETS.map((p) => p.reason)).size).toBe(CONDUCT_PRESETS.length);
  });
});

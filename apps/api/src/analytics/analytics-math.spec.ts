import { correlation, describe as describeScores, difficultyOf, histogram, histogram10, isDeclining, itemStats, levelCounts, levelOf, longestStreak, pct, rankOf, riskFlags, trendSlope } from './analytics-math';
import { safeLink, vnDate } from '../notifications/notifications.service';

describe('analytics math', () => {
  it('xếp mức theo TT22', () => {
    expect(levelOf(8)).toBe('TOT');
    expect(levelOf(7.9)).toBe('KHA');
    expect(levelOf(6.5)).toBe('KHA');
    expect(levelOf(5)).toBe('DAT');
    expect(levelOf(4.9)).toBe('CHUA_DAT');
    expect(levelOf(null)).toBeNull();
    expect(levelCounts([9, 7, 5, 3, null])).toEqual({ TOT: 1, KHA: 1, DAT: 1, CHUA_DAT: 1, NONE: 1 });
  });

  it('tỉ lệ và phân bố', () => {
    expect(pct(1, 3)).toBe(33.3);
    expect(pct(0, 0)).toBeNull();
    expect(histogram([1, 4, 5, 7, 8, 10])).toEqual([1, 1, 1, 1, 2]);
  });

  it('phát hiện điểm giảm (cần ≥ 4 điểm)', () => {
    expect(isDeclining([8, 8, 6, 6])).toBe(true);
    expect(isDeclining([8, 6])).toBe(false);
    expect(isDeclining([7, 7, 6.5, 6.5])).toBe(false);
  });

  it('thống kê mô tả và phổ điểm 10 cột', () => {
    const d = describeScores([2, 4, 6, 8, 10]);
    expect(d).toMatchObject({ n: 5, mean: 6, median: 6, min: 2, max: 10, q1: 4, q3: 8, passRate: 60, goodRate: 40 });
    expect(d.sd).toBeCloseTo(2.83, 2);
    expect(describeScores([]).mean).toBeNull();
    expect(histogram10([0, 0.5, 4.99, 5, 9.5, 10])).toEqual([2, 0, 0, 0, 1, 1, 0, 0, 0, 2]);
    expect(rankOf(8, [9, 8, 8, 7])).toBe(2);
  });

  it('phân tích câu hỏi: độ khó và độ phân biệt', () => {
    // Nhóm điểm cao làm đúng, nhóm thấp làm sai → phân biệt tốt
    const good = [9, 8, 7, 6, 5, 4, 3, 2].map((t) => ({ total: t, ratio: t >= 6 ? 1 : 0 }));
    expect(itemStats(good)).toEqual({ p: 0.5, d: 1 });
    // Ngược lại → D âm (nghi sai đáp án)
    const bad = [9, 8, 7, 6, 5, 4, 3, 2].map((t) => ({ total: t, ratio: t >= 6 ? 0 : 1 }));
    expect(itemStats(bad).d).toBe(-1);
    expect(itemStats([{ total: 5, ratio: 1 }]).d).toBeNull();
    expect(difficultyOf(0.1)).toBe('TOO_HARD');
    expect(difficultyOf(0.6)).toBe('GOOD');
    expect(difficultyOf(0.95)).toBe('TOO_EASY');
  });

  it('xu hướng, tương quan, chuỗi vắng', () => {
    expect(trendSlope([5, 6, 7, 8])).toBe(1);
    expect(trendSlope([8, 8])).toBeNull();
    expect(correlation([[1, 2], [2, 4], [3, 6], [4, 8], [5, 10]])).toBe(1);
    expect(correlation([[1, 1], [1, 2], [1, 3], [1, 4], [1, 5]])).toBeNull();
    expect(longestStreak([true, false, true, true, true, false])).toBe(3);
  });

  it('lý do cần quan tâm', () => {
    const base = { average: 7, scores10: [7, 7], attendanceTotal: 10, absentExcused: 0, absentUnexcused: 0, missing: 0 };
    expect(riskFlags(base)).toEqual([]);
    expect(riskFlags({ ...base, average: 4.5 })).toEqual(['ĐTB dưới 5']);
    expect(riskFlags({ ...base, absentUnexcused: 3 })).toEqual(['Vắng nhiều']);
    expect(riskFlags({ ...base, absentExcused: 3 })).toEqual(['Vắng nhiều']);
    expect(riskFlags({ ...base, missing: 2 })).toEqual(['Thiếu 2 bài']);
  });
});

describe('notifications helpers', () => {
  it('chỉ nhận liên kết nội bộ', () => {
    expect(safeLink('/student/grades')).toBe('/student/grades');
    expect(safeLink('/student/assignments/abc?x=1')).toBe('/student/assignments/abc?x=1');
    expect(safeLink('//evil.com')).toBeNull();
    expect(safeLink('https://evil.com')).toBeNull();
    expect(safeLink('javascript:alert(1)')).toBeNull();
    expect(safeLink('/\\evil.com')).toBeNull();
    expect(safeLink('/a b')).toBeNull();
  });

  it('ngày theo giờ Việt Nam', () => {
    expect(vnDate(new Date('2026-12-13T18:30:00Z'))).toBe('2026-12-14');
    expect(vnDate(new Date('2026-12-13T16:59:00Z'))).toBe('2026-12-13');
  });
});

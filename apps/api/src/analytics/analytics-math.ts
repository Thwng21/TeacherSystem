/** Hàm thuần cho phân hệ Phân tích (có unit test). */

export type Level = 'TOT' | 'KHA' | 'DAT' | 'CHUA_DAT';

/** Mức kết quả học tập môn đánh giá bằng điểm số (TT22): Tốt ≥ 8; Khá ≥ 6,5; Đạt ≥ 5; Chưa đạt < 5. */
export function levelOf(avg: number | null | undefined): Level | null {
  if (avg === null || avg === undefined || !Number.isFinite(avg)) return null;
  if (avg >= 8) return 'TOT';
  if (avg >= 6.5) return 'KHA';
  if (avg >= 5) return 'DAT';
  return 'CHUA_DAT';
}

export function levelCounts(avgs: (number | null)[]): Record<Level | 'NONE', number> {
  const out = { TOT: 0, KHA: 0, DAT: 0, CHUA_DAT: 0, NONE: 0 };
  for (const a of avgs) out[levelOf(a) ?? 'NONE']++;
  return out;
}

export const mean = (xs: number[]): number | null => (xs.length ? Math.round((xs.reduce((t, x) => t + x, 0) / xs.length) * 100) / 100 : null);

/** Tỉ lệ phần trăm làm tròn; mẫu bằng 0 → null. */
export const pct = (part: number, total: number): number | null => (total > 0 ? Math.round((part / total) * 1000) / 10 : null);

/**
 * Điểm đang giảm: trung bình 2 điểm gần nhất thấp hơn trung bình các điểm trước đó ít nhất 1,5
 * (cần tối thiểu 4 điểm để tránh báo động giả).
 */
export function isDeclining(scores10: number[]): boolean {
  if (scores10.length < 4) return false;
  const recent = scores10.slice(-2);
  const before = scores10.slice(0, -2);
  return mean(before)! - mean(recent)! >= 1.5;
}

export interface StudentSignals {
  average: number | null;
  scores10: number[];
  attendanceTotal: number;
  absentUnexcused: number;
  absentExcused: number;
  missing: number;
}

/** Lý do cần quan tâm (rỗng = ổn). */
export function riskFlags(s: StudentSignals): string[] {
  const flags: string[] = [];
  if (s.average !== null && s.average < 5) flags.push('ĐTB dưới 5');
  else if (isDeclining(s.scores10)) flags.push('Điểm đang giảm');
  const absent = s.absentUnexcused + s.absentExcused;
  if (s.absentUnexcused >= 3 || (s.attendanceTotal >= 5 && absent / s.attendanceTotal > 0.2)) flags.push('Vắng nhiều');
  if (s.missing >= 2) flags.push(`Thiếu ${s.missing} bài`);
  return flags;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Thống kê mô tả một dãy điểm. */
export interface Describe {
  n: number;
  mean: number | null;
  median: number | null;
  /** Độ lệch chuẩn (tổng thể) — càng lớn điểm càng phân tán */
  sd: number | null;
  min: number | null;
  max: number | null;
  q1: number | null;
  q3: number | null;
  /** % đạt từ 5 trở lên */
  passRate: number | null;
  /** % từ 8 trở lên */
  goodRate: number | null;
}

function quantile(sorted: number[], p: number): number {
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return r2(sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo));
}

export function describe(xs: number[]): Describe {
  if (!xs.length) return { n: 0, mean: null, median: null, sd: null, min: null, max: null, q1: null, q3: null, passRate: null, goodRate: null };
  const s = [...xs].sort((a, b) => a - b);
  const m = xs.reduce((t, x) => t + x, 0) / xs.length;
  const sd = Math.sqrt(xs.reduce((t, x) => t + (x - m) ** 2, 0) / xs.length);
  return {
    n: xs.length,
    mean: r2(m),
    median: quantile(s, 0.5),
    sd: r2(sd),
    min: s[0],
    max: s[s.length - 1],
    q1: quantile(s, 0.25),
    q3: quantile(s, 0.75),
    passRate: pct(xs.filter((x) => x >= 5).length, xs.length),
    goodRate: pct(xs.filter((x) => x >= 8).length, xs.length),
  };
}

/** Phổ điểm 10 cột: [0;1), [1;2) … [9;10]. */
export function histogram10(scores10: number[]): number[] {
  const bins = new Array<number>(10).fill(0);
  for (const v of scores10) bins[Math.min(9, Math.max(0, Math.floor(v)))]++;
  return bins;
}

/** Thứ hạng (1 = cao nhất, đồng hạng cùng số) của `v` trong `all`. */
export const rankOf = (v: number, all: number[]) => 1 + all.filter((x) => x > v).length;

/**
 * Phân tích câu hỏi (item analysis) theo lý thuyết khảo thí cổ điển.
 * Mỗi hàng: tổng điểm bài của học sinh + tỉ lệ điểm đạt (0..1) ở câu đang xét.
 *  - Độ khó p = tỉ lệ điểm trung bình của câu (cao = dễ).
 *  - Độ phân biệt D = p(nhóm 27% điểm cao) − p(nhóm 27% điểm thấp).
 */
export function itemStats(rows: { total: number; ratio: number }[]): { p: number | null; d: number | null } {
  if (!rows.length) return { p: null, d: null };
  const p = rows.reduce((t, r) => t + r.ratio, 0) / rows.length;
  if (rows.length < 4) return { p: r2(p), d: null };
  const s = [...rows].sort((a, b) => b.total - a.total);
  const k = Math.max(1, Math.round(rows.length * 0.27));
  const avg = (xs: typeof rows) => xs.reduce((t, r) => t + r.ratio, 0) / xs.length;
  return { p: r2(p), d: r2(avg(s.slice(0, k)) - avg(s.slice(-k))) };
}

export type ItemVerdict = 'TOO_HARD' | 'HARD' | 'GOOD' | 'EASY' | 'TOO_EASY';
/** Xếp loại độ khó: < 0,2 rất khó · < 0,4 khó · ≤ 0,8 vừa · ≤ 0,9 dễ · > 0,9 rất dễ. */
export function difficultyOf(p: number | null): ItemVerdict | null {
  if (p === null) return null;
  if (p < 0.2) return 'TOO_HARD';
  if (p < 0.4) return 'HARD';
  if (p <= 0.8) return 'GOOD';
  if (p <= 0.9) return 'EASY';
  return 'TOO_EASY';
}

/** Hệ số tương quan Pearson (null khi không đủ dữ liệu hoặc một dãy không đổi). */
export function correlation(pairs: [number, number][]): number | null {
  if (pairs.length < 5) return null;
  const mx = pairs.reduce((t, p) => t + p[0], 0) / pairs.length;
  const my = pairs.reduce((t, p) => t + p[1], 0) / pairs.length;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const [x, y] of pairs) {
    sxy += (x - mx) * (y - my);
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
  }
  if (!sxx || !syy) return null;
  return r2(sxy / Math.sqrt(sxx * syy));
}

/** Độ dốc xu hướng (điểm thay đổi trung bình mỗi bài) theo hồi quy tuyến tính trên thứ tự bài. */
export function trendSlope(ys: number[]): number | null {
  if (ys.length < 3) return null;
  const n = ys.length;
  const mx = (n - 1) / 2;
  const my = ys.reduce((t, y) => t + y, 0) / n;
  let num = 0;
  let den = 0;
  ys.forEach((y, x) => {
    num += (x - mx) * (y - my);
    den += (x - mx) ** 2;
  });
  return r2(num / den);
}

/** Chuỗi vắng liên tiếp dài nhất (status: true = vắng). */
export function longestStreak(flags: boolean[]): number {
  let best = 0;
  let cur = 0;
  for (const f of flags) {
    cur = f ? cur + 1 : 0;
    best = Math.max(best, cur);
  }
  return best;
}

/** Phân bố điểm (thang 10) theo 5 khoảng: <3,5 · 3,5–<5 · 5–<6,5 · 6,5–<8 · ≥8 */
export function histogram(scores10: number[]): number[] {
  const bins = [0, 0, 0, 0, 0];
  for (const v of scores10) {
    if (v < 3.5) bins[0]++;
    else if (v < 5) bins[1]++;
    else if (v < 6.5) bins[2]++;
    else if (v < 8) bins[3]++;
    else bins[4]++;
  }
  return bins;
}

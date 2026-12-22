/**
 * Điểm cộng / nề nếp: lý do có sẵn, huy hiệu và tổng kết tuần.
 * Huy hiệu luôn được tính lại từ các bản ghi nên hoàn tác một lần cộng điểm là huy hiệu tự đúng.
 */

export const CONDUCT_MAX_POINTS = 20;

export type ConductGroup = 'SPEAK' | 'HELP' | 'WORK' | 'PRACTICE' | 'DISCIPLINE';

export interface ConductPreset {
  reason: string;
  points: number;
  group: ConductGroup;
}

export const CONDUCT_PRESETS: ConductPreset[] = [
  { reason: 'Phát biểu xây dựng bài', points: 1, group: 'SPEAK' },
  { reason: 'Trả lời đúng câu hỏi khó', points: 2, group: 'SPEAK' },
  { reason: 'Hoàn thành bài sớm', points: 1, group: 'WORK' },
  { reason: 'Làm bài tập đầy đủ', points: 1, group: 'WORK' },
  { reason: 'Thực hành tốt', points: 2, group: 'PRACTICE' },
  { reason: 'Sản phẩm sáng tạo', points: 3, group: 'PRACTICE' },
  { reason: 'Giúp đỡ bạn', points: 2, group: 'HELP' },
  { reason: 'Làm việc nhóm tốt', points: 1, group: 'HELP' },
  { reason: 'Tiến bộ rõ rệt', points: 2, group: 'WORK' },
  { reason: 'Quên đồ dùng học tập', points: -1, group: 'DISCIPLINE' },
  { reason: 'Chưa làm bài tập', points: -1, group: 'DISCIPLINE' },
  { reason: 'Nói chuyện riêng', points: -1, group: 'DISCIPLINE' },
  { reason: 'Dùng máy sai mục đích', points: -2, group: 'DISCIPLINE' },
  { reason: 'Vào lớp muộn', points: -1, group: 'DISCIPLINE' },
];

const GROUP_OF = new Map(CONDUCT_PRESETS.map((p) => [p.reason.toLowerCase(), p.group]));

export interface ConductEntry {
  points: number;
  reason: string;
  /** YYYY-MM-DD */
  date: string;
}

export interface ConductTotals {
  /** Tổng điểm (cộng trừ) */
  total: number;
  plus: number;
  minus: number;
  /** Số lần được cộng / bị trừ */
  plusCount: number;
  minusCount: number;
}

export function conductTotals(list: ConductEntry[]): ConductTotals {
  const r: ConductTotals = { total: 0, plus: 0, minus: 0, plusCount: 0, minusCount: 0 };
  for (const e of list) {
    r.total += e.points;
    if (e.points > 0) {
      r.plus += e.points;
      r.plusCount++;
    } else if (e.points < 0) {
      r.minus -= e.points;
      r.minusCount++;
    }
  }
  return r;
}

const DAY = 86_400_000;

/** Thứ Hai của tuần chứa ngày YYYY-MM-DD. */
export function mondayOf(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  const dow = d.getUTCDay();
  return new Date(d.getTime() - (dow === 0 ? 6 : dow - 1) * DAY).toISOString().slice(0, 10);
}

export type BadgeTint = 'sun' | 'sky' | 'coral' | 'leaf' | 'grape' | 'teal' | 'rose';

export interface BadgeInfo {
  key: string;
  name: string;
  /** Cách đạt được, viết cho học sinh đọc */
  how: string;
  tint: BadgeTint;
  goal: number;
}

export const BADGES: BadgeInfo[] = [
  { key: 'START', name: 'Khởi đầu tốt', how: 'Được cộng 5 điểm', tint: 'leaf', goal: 5 },
  { key: 'STAR', name: 'Ngôi sao lớp học', how: 'Được cộng 20 điểm', tint: 'sun', goal: 20 },
  { key: 'GOLD', name: 'Bảng vàng', how: 'Được cộng 50 điểm', tint: 'coral', goal: 50 },
  { key: 'SPEAKER', name: 'Tiếng nói tự tin', how: 'Phát biểu được cộng điểm 5 lần', tint: 'sky', goal: 5 },
  { key: 'HELPER', name: 'Bạn tốt', how: 'Giúp bạn hoặc làm nhóm tốt 3 lần', tint: 'rose', goal: 3 },
  { key: 'MAKER', name: 'Bàn tay sáng tạo', how: 'Thực hành được khen 3 lần', tint: 'grape', goal: 3 },
  { key: 'STEADY', name: 'Bền bỉ', how: 'Được cộng điểm trong 4 tuần khác nhau', tint: 'teal', goal: 4 },
];

export interface BadgeProgress extends BadgeInfo {
  value: number;
  earned: boolean;
}

export function badgeProgress(list: ConductEntry[]): BadgeProgress[] {
  const good = list.filter((e) => e.points > 0);
  const plus = good.reduce((n, e) => n + e.points, 0);
  const inGroup = (g: ConductGroup) => good.filter((e) => GROUP_OF.get(e.reason.trim().toLowerCase()) === g).length;
  const value: Record<string, number> = {
    START: plus,
    STAR: plus,
    GOLD: plus,
    SPEAKER: inGroup('SPEAK'),
    HELPER: inGroup('HELP'),
    MAKER: inGroup('PRACTICE'),
    STEADY: new Set(good.map((e) => mondayOf(e.date))).size,
  };
  return BADGES.map((b) => ({ ...b, value: Math.min(value[b.key], b.goal), earned: value[b.key] >= b.goal }));
}

/** Thứ hạng kiểu "1, 2, 2, 4": bằng điểm thì cùng hạng. */
export function rankBy<T>(rows: T[], score: (r: T) => number): Map<T, number> {
  const sorted = [...rows].sort((a, b) => score(b) - score(a));
  const out = new Map<T, number>();
  sorted.forEach((r, i) => out.set(r, i && score(sorted[i - 1]) === score(r) ? out.get(sorted[i - 1])! : i + 1));
  return out;
}

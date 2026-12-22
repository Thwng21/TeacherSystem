/**
 * Sơ đồ chỗ ngồi. Ghế đánh số theo "hàng-cột" tính từ 0, hàng 0 gần bảng nhất,
 * cột 0 ở bên trái khi nhìn từ bàn giáo viên xuống lớp… xem theo hướng học sinh nhìn lên bảng.
 */

export const SEAT_MAX_ROWS = 12;
export const SEAT_MAX_COLS = 12;

export interface SeatingLayout {
  rows: number;
  cols: number;
  /** Lối đi nằm SAU các cột này (0-based) */
  aisles: number[];
  /** Ô không có ghế */
  off: string[];
  /** Ô ghế → id học sinh */
  seats: Record<string, string>;
  /** Học sinh giữ nguyên chỗ khi xếp lại tự động */
  pinned: string[];
  desk: 'left' | 'center' | 'right';
}

export const seatKey = (r: number, c: number) => `${r}-${c}`;

/** Bố cục mặc định đủ chỗ cho sĩ số: 4 dãy bàn đôi. */
export function defaultSeating(size: number): SeatingLayout {
  const cols = 8;
  return { rows: Math.min(SEAT_MAX_ROWS, Math.max(4, Math.ceil(size / cols))), cols, aisles: [1, 3, 5], off: [], seats: {}, pinned: [], desk: 'left' };
}

const int = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);

/** Làm sạch dữ liệu: bỏ ghế ngoài khung, ghế bị tắt, học sinh lạ hoặc ngồi hai chỗ. */
export function normalizeSeating(raw: unknown, studentIds: string[]): SeatingLayout {
  const base = defaultSeating(studentIds.length);
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof SeatingLayout, unknown>>;
  const rows = int(o.rows, 1, SEAT_MAX_ROWS, base.rows);
  const cols = int(o.cols, 1, SEAT_MAX_COLS, base.cols);
  const keys = new Set<string>();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) keys.add(seatKey(r, c));
  const off = Array.isArray(o.off) ? [...new Set(o.off.filter((k): k is string => typeof k === 'string' && keys.has(k)))] : [];
  const valid = new Set(studentIds);
  const seats: Record<string, string> = {};
  const used = new Set<string>();
  for (const [k, id] of Object.entries((o.seats && typeof o.seats === 'object' ? o.seats : {}) as Record<string, unknown>)) {
    if (!keys.has(k) || off.includes(k) || typeof id !== 'string' || !valid.has(id) || used.has(id)) continue;
    seats[k] = id;
    used.add(id);
  }
  return {
    rows,
    cols,
    aisles: (Array.isArray(o.aisles) ? [...new Set(o.aisles.filter((a): a is number => Number.isInteger(a) && (a as number) >= 0 && (a as number) < cols - 1))] : base.aisles.filter((a) => a < cols - 1)).sort((a, b) => a - b),
    off,
    seats,
    pinned: Array.isArray(o.pinned) ? [...new Set(o.pinned.filter((id): id is string => typeof id === 'string' && used.has(id)))] : [],
    desk: o.desk === 'center' || o.desk === 'right' ? o.desk : 'left',
  };
}

/** Các ghế dùng được, từ bàn đầu xuống, trái sang phải. */
export function openSeats(l: SeatingLayout): string[] {
  const out: string[] = [];
  for (let r = 0; r < l.rows; r++) for (let c = 0; c < l.cols; c++) if (!l.off.includes(seatKey(r, c))) out.push(seatKey(r, c));
  return out;
}

export interface SeatStudent {
  id: string;
  number: number | null;
  gender: string | null;
}

export type SeatStrategy = 'NUMBER' | 'RANDOM' | 'MIXED';

function shuffle<T>(list: T[], rnd: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Xếp chỗ tự động; học sinh được ghim giữ nguyên chỗ. Em thừa (hết ghế) nằm ở danh sách chưa xếp. */
export function arrangeSeats(l: SeatingLayout, students: SeatStudent[], how: SeatStrategy, rnd: () => number = Math.random): SeatingLayout {
  const seats: Record<string, string> = {};
  for (const [k, id] of Object.entries(l.seats)) if (l.pinned.includes(id)) seats[k] = id;
  const placed = new Set(Object.values(seats));
  const rest = students.filter((s) => !placed.has(s.id));
  const free = openSeats(l).filter((k) => !seats[k]);
  if (how !== 'MIXED') {
    const order = how === 'RANDOM' ? shuffle(rest, rnd) : [...rest].sort((a, b) => (a.number ?? 999) - (b.number ?? 999));
    order.slice(0, free.length).forEach((s, i) => (seats[free[i]] = s.id));
    return { ...l, seats };
  }
  // Xen kẽ nam – nữ theo ô bàn cờ, để cả hai bên lẫn trước sau đều khác nhau nếu đủ người
  const girls = shuffle(rest.filter((s) => s.gender === 'FEMALE'), rnd);
  const others = shuffle(rest.filter((s) => s.gender !== 'FEMALE'), rnd);
  const need = free.slice(0, rest.length);
  for (const k of need) {
    const [r, c] = k.split('-').map(Number);
    const first = (r + c) % 2 === 0 ? girls : others;
    const s = first.pop() ?? (first === girls ? others : girls).pop();
    if (s) seats[k] = s.id;
  }
  return { ...l, seats };
}

/** Chuyển một em tới ghế; nếu ghế có người thì hai em đổi chỗ (hoặc em kia ra khỏi sơ đồ). `to` null = bỏ khỏi sơ đồ. */
export function moveSeat(l: SeatingLayout, studentId: string, to: string | null): SeatingLayout {
  if (to !== null && l.off.includes(to)) return l;
  const seats = { ...l.seats };
  const from = Object.keys(seats).find((k) => seats[k] === studentId) ?? null;
  if (from === to) return l;
  const other = to ? seats[to] : undefined;
  if (from) delete seats[from];
  if (to) seats[to] = studentId;
  if (other && from) seats[from] = other;
  const seated = new Set(Object.values(seats));
  return { ...l, seats, pinned: l.pinned.filter((id) => seated.has(id)) };
}

/** Mỗi dãy lùi xuống một bàn, bàn cuối lên đầu — đổi chỗ định kỳ công bằng. */
export function rotateSeats(l: SeatingLayout): SeatingLayout {
  const seats: Record<string, string> = {};
  const fixed = new Set(Object.keys(l.seats).filter((k) => l.pinned.includes(l.seats[k])));
  for (const k of fixed) seats[k] = l.seats[k];
  for (let c = 0; c < l.cols; c++) {
    const col = Array.from({ length: l.rows }, (_, r) => seatKey(r, c)).filter((k) => !l.off.includes(k) && !fixed.has(k));
    // Chỉ xoay trong đoạn có người, để không đẩy học sinh xuống bàn trống phía sau
    const last = col.reduce((m, k, i) => (l.seats[k] ? i : m), -1);
    for (let i = 0; i <= last; i++) if (l.seats[col[i]]) seats[col[(i + 1) % (last + 1)]] = l.seats[col[i]];
  }
  return { ...l, seats };
}

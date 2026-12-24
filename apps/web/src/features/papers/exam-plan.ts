import { givenName } from '@/lib/format';

/** Xếp phòng thi. Hàm thuần: cùng dữ liệu vào thì luôn ra cùng kết quả (kể cả xếp ngẫu nhiên). */

export interface Examinee {
  key: string;
  id: string;
  fullName: string;
  className: string;
  studentCode: string;
  dateOfBirth: string | null;
}

export type Order = 'abc' | 'class' | 'mix' | 'random' | 'code' | 'given';
export const ORDERS: Record<Order, { label: string; note: string }> = {
  abc: { label: 'Theo tên A, B, C', note: 'Trộn các lớp, xếp theo tên rồi tới họ đệm.' },
  class: { label: 'Theo lớp, trong lớp theo A, B, C', note: 'Hết lớp này tới lớp kia.' },
  mix: { label: 'Xen kẽ các lớp', note: 'Hai em ngồi cạnh nhau thường khác lớp.' },
  random: { label: 'Ngẫu nhiên', note: 'Bấm “Xáo lại” để đổi kết quả khác.' },
  code: { label: 'Theo mã hoặc số báo danh có sẵn', note: 'Em chưa có mã xếp cuối.' },
  given: { label: 'Giữ thứ tự danh sách gốc', note: 'Đúng thứ tự trong file Excel hoặc danh sách lớp.' },
};

export interface Room {
  id: string;
  /** Để trống = tự đánh số */
  name: string;
  seats: number;
  place: string;
  sup1: string;
  sup2: string;
}

export interface ExamConfig {
  /** seats: biết số em mỗi phòng; count: biết số phòng; custom: tự đặt từng phòng */
  mode: 'seats' | 'count' | 'custom';
  seats: number;
  count: number;
  rooms: Room[];
  /** Tên phòng đầu tiên, các phòng sau tự tăng số: "01", "201", "P.101" */
  firstRoom: string;
  order: Order;
  seed: number;
  /** Không xếp chung phòng các em khác khối / khác lớp */
  apart: 'none' | 'grade' | 'class';
  fill: 'even' | 'full';
  /** Thứ tự trong từng phòng */
  inside: 'order' | 'abc' | 'sbd';
  sbdFrom: 'seat' | 'abc' | 'code';
  sbdScope: 'all' | 'grade' | 'room';
  sbdPrefix: string;
  sbdStart: number;
  sbdDigits: number;
}

export const DEFAULT_EXAM: ExamConfig = {
  mode: 'seats',
  seats: 24,
  count: 4,
  rooms: [],
  firstRoom: '01',
  order: 'abc',
  seed: 1,
  apart: 'none',
  fill: 'even',
  inside: 'order',
  sbdFrom: 'seat',
  sbdScope: 'all',
  sbdPrefix: '',
  sbdStart: 1,
  sbdDigits: 3,
};

export type Seated<T> = T & { sbd: string; moved: boolean };
export interface PlannedRoom<T> extends Room {
  label: string;
  list: Seated<T>[];
}
export interface Plan<T> {
  rooms: PlannedRoom<T>[];
  /** Các em chưa có chỗ */
  left: T[];
  total: number;
  warnings: string[];
}

const vi = (a: string, b: string) => a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' });
export const byName = (a: { fullName: string }, b: { fullName: string }) => vi(givenName(a.fullName), givenName(b.fullName)) || vi(a.fullName, b.fullName);
export const gradeOf = (className: string) => /\d{1,2}/.exec(className)?.[0].replace(/^0/, '') ?? '';
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.floor(Number.isFinite(n) ? n : lo)));

/** "P.09" → "P.10"; không có số thì thêm số vào cuối */
export function roomName(first: string, i: number): string {
  const m = /^(.*?)(\d+)(\D*)$/.exec(first.trim() || '01');
  if (!m) return i ? `${first.trim()} ${i + 1}` : first.trim();
  return m[1] + String(Number(m[2]) + i).padStart(m[2].length, '0') + m[3];
}

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sortPeople<T extends Examinee>(people: T[], order: Order, seed: number): T[] {
  const list = [...people];
  const tie = (a: T, b: T) => byName(a, b) || vi(a.className, b.className) || (a.dateOfBirth ?? '').localeCompare(b.dateOfBirth ?? '');
  if (order === 'abc') return list.sort(tie);
  if (order === 'class') return list.sort((a, b) => vi(a.className, b.className) || tie(a, b));
  if (order === 'code') return list.sort((a, b) => Number(!a.studentCode) - Number(!b.studentCode) || vi(a.studentCode, b.studentCode) || tie(a, b));
  if (order === 'random') {
    // Sắp trước để kết quả chỉ phụ thuộc số xáo, không phụ thuộc thứ tự bấm chọn
    list.sort((a, b) => tie(a, b) || a.key.localeCompare(b.key));
    const r = random(seed);
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  if (order === 'mix') {
    // Rải đều từng lớp trên cả danh sách: lớp đông, lớp vắng đều có mặt ở mọi phòng
    const groups = new Map<string, T[]>();
    for (const p of list.sort(tie)) groups.set(p.className, [...(groups.get(p.className) ?? []), p]);
    return [...groups]
      .sort((a, b) => vi(a[0], b[0]))
      .flatMap(([, g], k) => g.map((p, i) => ({ p, at: (i + 0.5) / g.length, k })))
      .sort((a, b) => a.at - b.at || a.k - b.k)
      .map((x) => x.p);
  }
  return list;
}

function groupsOf<T extends Examinee>(people: T[], apart: ExamConfig['apart']): T[][] {
  if (apart === 'none') return people.length ? [people] : [];
  const map = new Map<string, T[]>();
  for (const p of people) {
    const k = apart === 'grade' ? gradeOf(p.className) : p.className;
    map.set(k, [...(map.get(k) ?? []), p]);
  }
  return [...map].sort((a, b) => vi(a[0], b[0])).map((x) => x[1]);
}

/** Danh sách phòng theo cách đặt: đủ phòng cho số em mỗi phòng, hoặc đủ chỗ cho số phòng. */
export function roomsFor(people: Examinee[], c: ExamConfig): Room[] {
  const meta = (i: number, seats: number): Room => {
    const m = c.rooms[i];
    return { id: m?.id ?? `r${i + 1}`, name: m?.name ?? '', place: m?.place ?? '', sup1: m?.sup1 ?? '', sup2: m?.sup2 ?? '', seats };
  };
  if (c.mode === 'custom') return c.rooms.map((_, i) => meta(i, clamp(c.rooms[i].seats, 0, 500)));
  const sizes = groupsOf([...new Map(people.map((p) => [p.id, p])).values()], c.apart).map((g) => g.length);
  if (c.mode === 'seats') {
    const seats = clamp(c.seats, 1, 500);
    return Array.from({ length: sizes.reduce((n, s) => n + Math.ceil(s / seats), 0) }, (_, i) => meta(i, seats));
  }
  const count = clamp(c.count, 1, 200);
  let seats = Math.max(1, Math.ceil(sizes.reduce((a, b) => a + b, 0) / count));
  const most = Math.max(1, ...sizes);
  while (seats < most && sizes.reduce((n, s) => n + Math.ceil(s / seats), 0) > count) seats++;
  return Array.from({ length: count }, (_, i) => meta(i, seats));
}

/** pins: em được chuyển tay → phòng */
export function planExam<T extends Examinee>(people: T[], c: ExamConfig, pins: Record<string, string>): Plan<T> {
  const warnings: string[] = [];
  const unique = [...new Map(people.map((p) => [p.id, p])).values()];
  const rooms = roomsFor(unique, c);
  const ids = new Set(rooms.map((r) => r.id));
  const pinned = (p: T) => (pins[p.id] && ids.has(pins[p.id]) ? pins[p.id] : null);

  // Hạng của mỗi em theo cách sắp, dùng cho cả thứ tự trong phòng
  const groups = groupsOf(unique, c.apart).map((g) => sortPeople(g, c.order, c.seed));
  const rank = new Map(groups.flat().map((p, i) => [p.id, i]));
  const seated = new Map<string, T[]>(rooms.map((r) => [r.id, []]));
  const free = new Map(rooms.map((r) => [r.id, r.seats]));
  let left: T[] = [];
  const waiting = groups;

  // Chia phòng cho từng nhóm (khối, lớp): đủ chỗ trước, phòng dư thì thêm cho nhóm đang chật
  const share: Room[][] = waiting.map(() => []);
  if (c.apart === 'none') {
    if (share.length) share[0] = rooms;
  } else {
    const spare = [...rooms];
    waiting.forEach((g, i) => {
      let need = g.length;
      while (need > 0 && spare.length) {
        const r = spare.shift()!;
        share[i].push(r);
        need -= free.get(r.id)!;
      }
    });
    if (c.fill === 'even') {
      while (spare.length) {
        const load = waiting.map((g, i) => (share[i].length ? g.length / share[i].length : 0));
        const i = load.indexOf(Math.max(...load));
        if (i < 0 || load[i] <= 1) break;
        share[i].push(spare.shift()!);
      }
      // Phòng thêm sau vẫn đứng đúng thứ tự: nhóm trước ở phòng số nhỏ
      const used = rooms.filter((r) => share.some((s) => s.includes(r)));
      const same = used.every((r) => r.seats === used[0].seats);
      if (same) {
        let at = 0;
        share.forEach((s, i) => {
          share[i] = used.slice(at, at + s.length);
          at += s.length;
        });
      }
    }
  }

  waiting.forEach((g, i) => {
    const mine = share[i];
    const take = new Map(mine.map((r) => [r.id, 0]));
    if (c.fill === 'full') {
      let need = g.length;
      for (const r of mine) {
        const n = Math.min(need, free.get(r.id)!);
        take.set(r.id, n);
        need -= n;
      }
    } else {
      // Rót đều: mỗi lượt thêm một em vào phòng đang ít em nhất còn chỗ
      for (let n = 0; n < g.length; n++) {
        let best: Room | null = null;
        let least = Infinity;
        for (const r of mine) {
          const now = seated.get(r.id)!.length + take.get(r.id)!;
          if (take.get(r.id)! < free.get(r.id)! && now < least) {
            least = now;
            best = r;
          }
        }
        if (!best) break;
        take.set(best.id, take.get(best.id)! + 1);
      }
    }
    let at = 0;
    const add: [string, T[]][] = [];
    for (const r of mine) {
      const n = take.get(r.id)!;
      add.push([r.id, g.slice(at, at + n)]);
      at += n;
    }
    for (const [id, list] of add) seated.get(id)!.push(...list);
    left.push(...g.slice(at));
  });

  // Chuyển tay làm sau cùng: chỉ em đó đổi phòng, các em khác giữ nguyên chỗ
  for (const p of unique) {
    const to = pinned(p);
    if (!to) continue;
    for (const [id, list] of seated) seated.set(id, list.filter((x) => x.id !== p.id));
    left = left.filter((x) => x.id !== p.id);
    seated.get(to)!.push(p);
  }

  // ───── Số báo danh ─────
  const inOrder = (a: T, b: T) => (c.inside === 'abc' ? byName(a, b) : 0) || rank.get(a.id)! - rank.get(b.id)!;
  for (const list of seated.values()) list.sort(inOrder);
  const labels = rooms.map((r, i) => r.name.trim() || roomName(c.firstRoom, i));
  const sbd = new Map<string, string>();
  const placed = rooms.flatMap((r, i) => seated.get(r.id)!.map((p) => ({ p, room: labels[i], roomId: r.id })));
  if (c.sbdFrom === 'code') for (const { p } of placed) sbd.set(p.id, p.studentCode);
  else {
    const walk = c.sbdFrom === 'abc' ? [...placed].sort((a, b) => byName(a.p, b.p) || vi(a.p.className, b.p.className)) : placed;
    const scopeOf = (x: (typeof placed)[number]) => (c.sbdScope === 'grade' ? gradeOf(x.p.className) : c.sbdScope === 'room' ? x.roomId : '');
    const sizes = new Map<string, number>();
    for (const x of walk) sizes.set(scopeOf(x), (sizes.get(scopeOf(x)) ?? 0) + 1);
    const start = clamp(c.sbdStart, 0, 999_999);
    const digits = Math.max(clamp(c.sbdDigits, 1, 8), String(start + Math.max(0, ...sizes.values()) - 1).length);
    const count = new Map<string, number>();
    for (const x of walk) {
      const k = scopeOf(x);
      const n = count.get(k) ?? 0;
      count.set(k, n + 1);
      const prefix = c.sbdPrefix.replace(/\{khối\}|\{khoi\}/gi, gradeOf(x.p.className)).replace(/\{lớp\}|\{lop\}/gi, x.p.className).replace(/\{phòng\}|\{phong\}/gi, x.room);
      sbd.set(x.p.id, prefix + String(start + n).padStart(digits, '0'));
    }
  }

  const planned = rooms.map((r, i): PlannedRoom<T> => {
    const list = seated.get(r.id)!.map((p) => ({ ...p, sbd: sbd.get(p.id) ?? '', moved: !!pinned(p) }));
    if (c.inside === 'sbd') list.sort((a, b) => vi(a.sbd, b.sbd));
    return { ...r, label: labels[i], list };
  });

  // ───── Cảnh báo ─────
  if (left.length) warnings.push(`Còn ${left.length} em chưa có chỗ. Hãy thêm phòng hoặc tăng số chỗ.`);
  const over = planned.filter((r) => r.list.length > r.seats);
  if (over.length) warnings.push(`Phòng ${over.map((r) => `${r.label} (${r.list.length}/${r.seats})`).join(', ')} đang quá số chỗ do chuyển tay.`);
  const empty = planned.filter((r) => !r.list.length);
  if (empty.length && placed.length) warnings.push(`Phòng ${empty.map((r) => r.label).join(', ')} không có em nào, sẽ không in.`);
  const dupRoom = labels.filter((l, i) => labels.indexOf(l) !== i);
  if (dupRoom.length) warnings.push(`Trùng tên phòng: ${[...new Set(dupRoom)].join(', ')}.`);
  const seen = new Map<string, number>();
  for (const v of sbd.values()) if (v) seen.set(v, (seen.get(v) ?? 0) + 1);
  const dup = [...seen].filter(([, n]) => n > 1).length;
  if (dup) warnings.push(c.sbdFrom === 'code' ? `Có ${dup} mã bị trùng.` : `Có ${dup} số báo danh bị trùng. Thêm {khối} hoặc {phòng} vào chữ đầu để phân biệt.`);
  if (c.sbdFrom === 'code') {
    const none = placed.filter((x) => !x.p.studentCode).length;
    if (none) warnings.push(`${none} em chưa có mã nên cột số báo danh để trống.`);
  }
  if (c.apart === 'grade' && unique.some((p) => !gradeOf(p.className))) warnings.push('Có em chưa ghi lớp nên không biết khối, đang xếp thành nhóm riêng.');
  if (c.apart !== 'none' && planned.some((r) => new Set(r.list.map((p) => (c.apart === 'grade' ? gradeOf(p.className) : p.className))).size > 1)) warnings.push(`Có phòng lẫn ${c.apart === 'grade' ? 'khối' : 'lớp'} do chuyển tay.`);
  const twins = new Set<string>();
  const first = new Map<string, T>();
  for (const p of unique) {
    const k = [p.fullName.toLowerCase(), p.className.toLowerCase(), p.dateOfBirth ?? ''].join('|');
    if (first.has(k)) twins.add(`${p.fullName}${p.className ? ` (${p.className})` : ''}`);
    else first.set(k, p);
  }
  if (twins.size) warnings.push(`Có thể bị nhập hai lần: ${[...twins].slice(0, 5).join(', ')}${twins.size > 5 ? '…' : ''}.`);
  return { rooms: planned, left, total: unique.length, warnings };
}

export function classCounts(list: { className: string }[]): string {
  const m = new Map<string, number>();
  for (const p of list) m.set(p.className || 'chưa ghi lớp', (m.get(p.className || 'chưa ghi lớp') ?? 0) + 1);
  return [...m].sort((a, b) => vi(a[0], b[0])).map(([k, n]) => `${k}: ${n}`).join(', ');
}

/** Chia nhóm học tập trong lớp. */

export const GROUP_MIN = 2;
export const GROUP_MAX = 15;

/** MIXED: trộn đều sức học và nam nữ. LEVEL: các em cùng sức học một nhóm (giao bài phân hóa). */
export type GroupStrategy = 'MIXED' | 'RANDOM' | 'LEVEL';

export interface ClassGroup {
  /** id học sinh */
  members: string[];
  leader: string | null;
}

export interface GroupStudent {
  id: string;
  gender: string | null;
  /** Điểm trung bình; null = chưa có điểm */
  average: number | null;
}

function shuffle<T>(list: T[], rnd: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Chia thành `count` nhóm, số em mỗi nhóm hơn kém nhau nhiều nhất một. */
export function makeGroups(students: GroupStudent[], count: number, how: GroupStrategy, rnd: () => number = Math.random): ClassGroup[] {
  const n = Math.min(Math.max(1, Math.round(count)), GROUP_MAX, Math.max(1, students.length));
  const list = shuffle(students, rnd);
  const groups: GroupStudent[][] = Array.from({ length: n }, () => []);
  if (how === 'RANDOM') list.forEach((s, i) => groups[i % n].push(s));
  else {
    // Em chưa có điểm coi như mức trung bình của lớp
    const known = list.filter((s) => s.average !== null);
    const mid = known.length ? known.reduce((t, s) => t + s.average!, 0) / known.length : 5;
    const level = (s: GroupStudent) => s.average ?? mid;
    list.sort((a, b) => level(b) - level(a));
    if (how === 'LEVEL') {
      let at = 0;
      groups.forEach((g, i) => {
        const size = Math.floor(list.length / n) + (i < list.length % n ? 1 : 0);
        g.push(...list.slice(at, at + size));
        at += size;
      });
    } else {
      // Mỗi vòng phát cho mỗi nhóm một em cùng tầm; trong vòng ưu tiên nhóm ít bạn cùng giới, rồi nhóm đang yếu hơn
      const same = (g: GroupStudent[], s: GroupStudent) => g.filter((x) => x.gender === s.gender).length;
      const sum = (g: GroupStudent[]) => g.reduce((t, x) => t + level(x), 0);
      for (const s of list) {
        const size = Math.min(...groups.map((g) => g.length));
        const free = groups.filter((g) => g.length === size);
        free.sort((a, b) => same(a, s) - same(b, s) || sum(a) - sum(b));
        free[0].push(s);
      }
    }
  }
  return groups.map((g) => ({ members: g.map((s) => s.id), leader: null }));
}

/** Làm sạch dữ liệu đã lưu: bỏ em không còn trong lớp hoặc nằm ở hai nhóm. */
export function normalizeGroups(raw: unknown, studentIds: string[]): ClassGroup[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set(studentIds);
  const used = new Set<string>();
  return raw.slice(0, GROUP_MAX).map((g) => {
    const o = (g && typeof g === 'object' ? g : {}) as { members?: unknown; leader?: unknown };
    const members = (Array.isArray(o.members) ? o.members : []).filter((id): id is string => {
      if (typeof id !== 'string' || !valid.has(id) || used.has(id)) return false;
      used.add(id);
      return true;
    });
    return { members, leader: typeof o.leader === 'string' && members.includes(o.leader) ? o.leader : null };
  });
}

/** Chuyển một em sang nhóm khác (to = null: ra khỏi mọi nhóm). */
export function moveToGroup(groups: ClassGroup[], studentId: string, to: number | null): ClassGroup[] {
  return groups.map((g, i) => {
    if (i === to) return g.members.includes(studentId) ? g : { ...g, members: [...g.members, studentId] };
    return g.members.includes(studentId) ? { members: g.members.filter((m) => m !== studentId), leader: g.leader === studentId ? null : g.leader } : g;
  });
}

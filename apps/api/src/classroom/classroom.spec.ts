import { makeGroups, moveToGroup, normalizeGroups } from '@teacheros/shared';
import { activeLesson, HelpQueue } from './help-queue';

const MIN = 60_000;
const kids = Array.from({ length: 13 }, (_, i) => ({ id: `s${i}`, gender: i % 2 ? 'MALE' : 'FEMALE', average: i === 12 ? null : 3 + i * 0.5 }));

describe('chia nhóm', () => {
  it.each(['MIXED', 'RANDOM', 'LEVEL'] as const)('%s: đủ mọi em, số em hơn kém nhau nhiều nhất một', (how) => {
    const g = makeGroups(kids, 4, how);
    expect(g.flatMap((x) => x.members).sort()).toEqual(kids.map((k) => k.id).sort());
    expect(g.map((x) => x.members.length).sort()).toEqual([3, 3, 3, 4]);
  });

  it('trộn đều: trung bình các nhóm gần nhau, nhóm nào cũng có cả nam và nữ', () => {
    const avg = new Map(kids.map((k) => [k.id, k.average ?? 5.75]));
    for (let t = 0; t < 30; t++) {
      const g = makeGroups(kids.slice(0, 12), 3, 'MIXED');
      const m = g.map((x) => x.members.reduce((s, id) => s + avg.get(id)!, 0) / x.members.length);
      expect(Math.max(...m) - Math.min(...m)).toBeLessThan(1);
      for (const x of g) expect(new Set(x.members.map((id) => kids.find((k) => k.id === id)!.gender)).size).toBe(2);
    }
  });

  it('cùng sức học: nhóm đầu khá nhất', () => {
    const g = makeGroups(kids.slice(0, 12), 3, 'LEVEL');
    expect(g[0].members.sort()).toEqual(['s10', 's11', 's8', 's9']);
  });

  it('không tạo nhóm trống; làm sạch dữ liệu; chuyển nhóm bỏ chức nhóm trưởng', () => {
    expect(makeGroups(kids.slice(0, 2), 6, 'RANDOM')).toHaveLength(2);
    expect(normalizeGroups([{ members: ['a', 'x', 'b'], leader: 'x' }, { members: ['a', 'c'], leader: 'c' }, null], ['a', 'b', 'c'])).toEqual([
      { members: ['a', 'b'], leader: null },
      { members: ['c'], leader: 'c' },
      { members: [], leader: null },
    ]);
    expect(moveToGroup([{ members: ['a'], leader: 'a' }, { members: ['b'], leader: null }], 'a', 1)).toEqual([
      { members: [], leader: null },
      { members: ['b', 'a'], leader: null },
    ]);
  });
});

describe('gọi giúp', () => {
  const a = { id: 'a', start: 0, end: 45 * MIN };
  const b = { id: 'b', start: 50 * MIN, end: 95 * MIN };

  it('chọn đúng tiết đang học, kể cả lúc chuyển tiết', () => {
    expect(activeLesson([b, a], -6 * MIN)).toBeNull();
    expect(activeLesson([b, a], -4 * MIN)?.id).toBe('a');
    expect(activeLesson([b, a], 47 * MIN)?.id).toBe('a');
    expect(activeLesson([b, a], 51 * MIN)?.id).toBe('b');
    expect(activeLesson([b, a], 106 * MIN)).toBeNull();
  });

  it('ai gọi trước đứng trước; gọi lại không mất chỗ', () => {
    const q = new HelpQueue();
    q.raise(a, 'x', 'Máy lỗi', 1000);
    q.raise(a, 'y', '', 2000);
    q.raise(a, 'x', 'Vẫn lỗi', 3000);
    expect(q.list('a', 4000)).toEqual([
      { studentId: 'x', note: 'Vẫn lỗi', waited: 3 },
      { studentId: 'y', note: '', waited: 2 },
    ]);
    q.lower('a', 'x');
    expect(q.list('a').map((h) => h.studentId)).toEqual(['y']);
  });

  it('tắt nút thì xóa hàng chờ và không nhận thêm; tiết cũ tự dọn', () => {
    const q = new HelpQueue();
    q.raise(a, 'x', '', 0);
    q.setOpen(a, false, 0);
    expect(q.list('a')).toEqual([]);
    expect(q.raise(a, 'x', '', 0)).toBe(false);
    q.raise(b, 'x', '', 200 * MIN);
    expect(q.isOpen('a')).toBe(true);
  });
});

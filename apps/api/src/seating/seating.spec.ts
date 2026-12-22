import { arrangeSeats, defaultSeating, moveSeat, normalizeSeating, openSeats, rotateSeats, type SeatingLayout, type SeatStudent } from '@teacheros/shared';

const students = (n: number): SeatStudent[] => Array.from({ length: n }, (_, i) => ({ id: `s${i + 1}`, number: i + 1, gender: i % 2 ? 'MALE' : 'FEMALE' }));
const ids = (n: number) => students(n).map((s) => s.id);
const seated = (l: SeatingLayout) => Object.values(l.seats).sort();
/** Bộ sinh số cố định để kết quả lặp lại được */
const rnd = () => {
  let x = 7;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647);
};

describe('Sơ đồ chỗ ngồi', () => {
  it('bố cục mặc định đủ chỗ cho cả lớp', () => {
    for (const n of [0, 1, 32, 45, 60]) expect(openSeats(defaultSeating(n)).length).toBeGreaterThanOrEqual(n);
  });

  it('làm sạch: bỏ ghế ngoài khung, ghế tắt, học sinh lạ và em ngồi hai chỗ', () => {
    const l = normalizeSeating({ rows: 2, cols: 3, aisles: [0, 9, 2], off: ['0-0', '9-9'], seats: { '0-0': 's1', '0-1': 's2', '0-2': 's2', '1-0': 'la', '5-5': 's3', '1-1': 's3' }, pinned: ['s3', 's1', 'la'], desk: 'x' }, ids(4));
    expect(l).toEqual({ rows: 2, cols: 3, aisles: [0], off: ['0-0'], seats: { '0-1': 's2', '1-1': 's3' }, pinned: ['s3'], desk: 'left' });
  });

  it.each([null, 5, [], { rows: 'a', seats: [] }])('dữ liệu hỏng %p vẫn ra sơ đồ hợp lệ', (raw) => {
    expect(normalizeSeating(raw, ids(3)).seats).toEqual({});
  });

  it.each(['NUMBER', 'RANDOM', 'MIXED'] as const)('xếp %s: mỗi em đúng một chỗ, em ghim giữ nguyên', (how) => {
    const base = { ...defaultSeating(30), seats: { '3-7': 's5' }, pinned: ['s5'], off: ['0-0'] };
    const l = arrangeSeats(base, students(30), how, rnd());
    expect(seated(l)).toEqual(ids(30).sort());
    expect(l.seats['3-7']).toBe('s5');
    expect(l.seats['0-0']).toBeUndefined();
  });

  it('hết ghế thì em thừa chưa có chỗ, không ai ngồi chồng', () => {
    const l = arrangeSeats({ ...defaultSeating(4), rows: 1, cols: 3 }, students(5), 'NUMBER');
    expect(l.seats).toEqual({ '0-0': 's1', '0-1': 's2', '0-2': 's3' });
  });

  it('xen kẽ nam nữ: hai em cạnh nhau khác giới khi đủ người', () => {
    const all = students(16);
    const l = arrangeSeats({ ...defaultSeating(16), rows: 2 }, all, 'MIXED', rnd());
    const g = (k: string) => all.find((s) => s.id === l.seats[k])!.gender;
    for (let r = 0; r < 2; r++) for (let c = 0; c < 7; c++) expect(g(`${r}-${c}`)).not.toBe(g(`${r}-${c + 1}`));
  });

  it('chuyển chỗ: đổi chỗ hai em, đưa em ngoài vào, bỏ ra', () => {
    const l = { ...defaultSeating(3), seats: { '0-0': 's1', '0-1': 's2' }, pinned: ['s1', 's2'], off: ['0-2'] };
    expect(moveSeat(l, 's1', '0-1').seats).toEqual({ '0-0': 's2', '0-1': 's1' });
    const out = moveSeat(l, 's3', '0-0');
    expect(out.seats).toEqual({ '0-0': 's3', '0-1': 's2' });
    expect(out.pinned).toEqual(['s2']);
    expect(moveSeat(l, 's1', null).seats).toEqual({ '0-1': 's2' });
    expect(moveSeat(l, 's1', '0-2')).toBe(l);
  });

  it('xoay bàn: đủ số lần thì về chỗ cũ, không mất em nào', () => {
    const l = arrangeSeats({ ...defaultSeating(24), rows: 3, off: ['1-2'] }, students(23), 'NUMBER');
    let x = l;
    for (let i = 0; i < 6; i++) {
      x = rotateSeats(x);
      expect(seated(x)).toEqual(ids(23).sort());
    }
    expect(x.seats).toEqual(l.seats);
    expect(rotateSeats(l).seats['1-0']).toBe(l.seats['0-0']);
  });
});

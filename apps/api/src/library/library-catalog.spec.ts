import { ALGO_SIMS, getAlgoSim, LIB_LESSONS, runAlgoSim, type SimStep } from '@teacheros/shared';

const last = (steps: SimStep[]) => steps[steps.length - 1];
const rnd = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed / 2147483648);

describe('Danh mục Kho học liệu', () => {
  it('khoá bài không trùng, mô phỏng tham chiếu đều tồn tại, bài nào cũng có nhiệm vụ', () => {
    const slugs = LIB_LESSONS.map((l) => l.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const l of LIB_LESSONS) {
      expect(l.tasks.length).toBeGreaterThan(0);
      for (const s of l.sims) expect(getAlgoSim(s)).toBeDefined();
    }
    for (const g of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) expect(LIB_LESSONS.some((l) => l.grade === g)).toBe(true);
  });

  it('bài sắp xếp nổi bọt lớp 7 và lớp 11 có mô phỏng', () => {
    const bubble = LIB_LESSONS.filter((l) => l.sims.includes('bubble-sort')).map((l) => l.slug);
    expect(bubble).toEqual(expect.arrayContaining(['tin7-bai16', 'tin11-bai21']));
  });
});

describe('Mô phỏng thuật toán', () => {
  it.each(ALGO_SIMS.map((s) => [s.id, s] as const))('%s: chạy được, mỗi bước trỏ đúng một dòng code có nội dung', (_id, sim) => {
    const { code, steps } = runAlgoSim(sim, sim.defaults);
    const lines = code.split('\n');
    expect(steps.length).toBeGreaterThan(2);
    for (const s of steps) {
      expect(s.line).toBeGreaterThanOrEqual(1);
      expect(s.line).toBeLessThanOrEqual(lines.length);
      expect(lines[s.line - 1].trim()).not.toBe('');
      expect(s.note.length).toBeGreaterThan(0);
    }
    expect(last(steps).out.length).toBeGreaterThan(0);
  });

  it('ba thuật toán sắp xếp cho kết quả giống sort() trên dữ liệu ngẫu nhiên; bước so sánh nằm ở dòng if/while', () => {
    const r = rnd(7);
    for (const id of ['bubble-sort', 'selection-sort', 'insertion-sort']) {
      const sim = getAlgoSim(id)!;
      for (let t = 0; t < 30; t++) {
        const arr = Array.from({ length: 1 + Math.floor(r() * 10) }, () => Math.floor(r() * 40) - 10);
        const { code, steps } = runAlgoSim(sim, { arr });
        const sorted = [...arr].sort((a, b) => a - b);
        expect(last(steps).arr).toEqual(sorted);
        expect(last(steps).out).toEqual([`[${sorted.join(', ')}]`]);
        const lines = code.split('\n');
        for (const s of steps) if (s.marks?.compare?.length && /So sánh|>/.test(s.note)) expect(lines[s.line - 1]).toMatch(/\bif\b|\bwhile\b/);
      }
    }
  });

  it('nổi bọt: số phép so sánh = n(n-1)/2, số lần đổi chỗ = số cặp ngược thứ tự', () => {
    const { steps } = runAlgoSim(getAlgoSim('bubble-sort')!, { arr: [5, 3, 8, 1, 4] });
    expect(last(steps).compares).toBe(10);
    // (5,3) (5,1) (5,4) (3,1) (8,1) (8,4)
    expect(last(steps).swaps).toBe(6);
  });

  it('tìm kiếm tuần tự / nhị phân trả đúng vị trí hoặc -1', () => {
    const lin = getAlgoSim('linear-search')!;
    expect(last(runAlgoSim(lin, { arr: [4, 9, 2, 7], target: 7 }).steps).out).toEqual(['3']);
    expect(last(runAlgoSim(lin, { arr: [4, 9, 2, 7], target: 6 }).steps).out).toEqual(['-1']);
    const bin = getAlgoSim('binary-search')!;
    const arr = [91, 2, 5, 8, 12, 16, 23, 38, 56, 72];
    const sorted = [...arr].sort((a, b) => a - b);
    for (const x of sorted) expect(last(runAlgoSim(bin, { arr, target: x }).steps).out).toEqual([String(sorted.indexOf(x))]);
    const miss = runAlgoSim(bin, { arr, target: 3 }).steps;
    expect(last(miss).out).toEqual(['-1']);
    expect(last(miss).compares).toBeLessThanOrEqual(4);
  });

  it('các chương trình lệnh cơ bản in đúng kết quả', () => {
    const out = (id: string, input: object) => last(runAlgoSim(getAlgoSim(id)!, input).steps).out;
    expect(out('sum-for', { n: 10 })).toContain('Tổng = 55');
    expect(out('gcd-while', { a: 48, b: 18 })).toContain('UCLN = 6');
    expect(out('prime-check', { n: 29 })).toContain('29 là số nguyên tố');
    expect(out('prime-check', { n: 1 })).toContain('1 không là số nguyên tố');
    expect(out('prime-check', { n: 49 })).toContain('49 không là số nguyên tố');
    expect(out('if-even-odd', { n: -4 })).toContain('-4 là số chẵn');
    expect(out('function-factorial', { n: 5 })).toContain('5 ! = 120');
    expect(out('string-count', { text: 'banana', char: 'a' })).toContain('Số chữ a : 3');
    expect(out('decimal-to-binary', { n: 13 })).toContain('1101');
    expect(out('find-max', { arr: [3, 9, 2] })).toContain('Lớn nhất: 9');
    expect(out('list-average', { arr: [8, 7, 9] })).toContain('Tổng: 24 - Trung bình: 8');
  });

  it('dữ liệu nhập được giới hạn để mô phỏng gọn', () => {
    const { input } = runAlgoSim(getAlgoSim('bubble-sort')!, { arr: Array.from({ length: 40 }, (_, i) => i * 1000) });
    expect(input.arr!.length).toBe(12);
    expect(Math.max(...input.arr!)).toBe(999);
    expect(runAlgoSim(getAlgoSim('function-factorial')!, { n: 999 }).input.n).toBe(15);
  });
});

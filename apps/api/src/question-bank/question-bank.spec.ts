import { bankFingerprint, type AssessmentQuestion, type BankPoolItem, MATRIX_PRESETS, type MatrixCell, matrixOrder, matrixSummary, pickByMatrix, toBankContent, toPublicQuestions, validateMatrix } from '@teacheros/shared';

const item = (id: string, topic: string | null, level: BankPoolItem['level'] = 'NB', usedCount = 0): BankPoolItem => ({ id, topic, level, usedCount, type: 'SINGLE_CHOICE' });
const cell = (topic: string | null, count: number, level: MatrixCell['level'] = null): MatrixCell => ({ topic, level, count, type: 'SINGLE_CHOICE', points: 1 });
const q: AssessmentQuestion = { id: '1', type: 'SINGLE_CHOICE', prompt: 'Thiết bị vào?', points: 1, options: ['Loa', 'Chuột'], answer: 1 };

describe('ngân hàng câu hỏi', () => {
  it('rút đủ câu, không trùng, ưu tiên câu ít dùng', () => {
    const pool = [item('a', 'A', 'NB', 3), item('b', 'A'), item('c', 'A', 'NB', 1), item('d', 'B')];
    const r = pickByMatrix(pool, [cell('A', 2)], 's');
    expect(r.shortages).toEqual([]);
    expect(r.picked[0].sort()).toEqual(['b', 'c']);
  });

  it('ô "mọi chủ đề" nhường câu cho ô cụ thể thay vì báo thiếu oan', () => {
    const pool = [item('a1', 'A'), item('a2', 'A'), item('b1', 'B', 'NB', 9), item('c1', 'C', 'NB', 9)];
    for (let s = 0; s < 30; s++) {
      const r = pickByMatrix(pool, [cell(null, 2), cell('A', 2)], `s${s}`);
      expect(r.shortages).toEqual([]);
      expect(new Set(r.picked.flat()).size).toBe(4);
      expect(r.picked[1].sort()).toEqual(['a1', 'a2']);
    }
  });

  it('nhường qua nhiều ô liên tiếp', () => {
    const pool = [item('x', 'A', 'NB'), item('y', 'A', 'TH'), item('z', 'B', 'TH')];
    // ô 1 nhận mọi câu, ô 2 nhận mức TH, ô 3 chỉ nhận chủ đề B
    const r = pickByMatrix(pool, [cell(null, 1), cell(null, 1, 'TH'), cell('B', 1)], 'k');
    expect(r.shortages).toEqual([]);
    expect(r.picked).toEqual([['x'], ['y'], ['z']]);
  });

  it('báo đúng số câu thiếu', () => {
    const r = pickByMatrix([item('a', 'A')], [cell('A', 3), cell('B', 1)], 's');
    expect(r.shortages).toEqual([
      { cell: 0, need: 3, have: 1 },
      { cell: 1, need: 1, have: 0 },
    ]);
  });

  it('kho 5.000 câu, ma trận lớn vẫn nhanh', () => {
    const pool = Array.from({ length: 5000 }, (_, i) => item(`q${i}`, `T${i % 20}`, (['NB', 'TH', 'VD', 'VDC'] as const)[i % 4]));
    const t = Date.now();
    const r = pickByMatrix(pool, [cell(null, 100), ...Array.from({ length: 20 }, (_, i) => cell(`T${i}`, 10))], 's');
    expect(r.shortages).toEqual([]);
    expect(new Set(r.picked.flat()).size).toBe(300);
    expect(Date.now() - t).toBeLessThan(2000);
  });

  it('so trùng: đảo phương án, khác hoa thường, khác điểm vẫn là một câu; khác nội dung thì không', () => {
    const base = bankFingerprint(q);
    expect(bankFingerprint({ ...q, id: '9', points: 5, prompt: '  thiết bị  VÀO? ', options: ['Chuột', 'Loa'], answer: 0 })).toBe(base);
    expect(bankFingerprint({ ...q, options: ['Loa', 'Bàn phím'] })).not.toBe(base);
    expect(bankFingerprint({ ...q, intro: 'Đọc đoạn sau' })).not.toBe(base);
  });

  it('bỏ thuộc tính riêng của đề và không để lộ mã ngân hàng cho học sinh', () => {
    const inExam = { ...q, section: 'PHẦN I', draft: true, bankId: 'secret-id' };
    expect(toBankContent(inExam)).toEqual(q);
    expect(JSON.stringify(toPublicQuestions([inExam]))).not.toContain('secret-id');
  });

  it('mẫu ma trận hợp lệ và đủ 10 điểm', () => {
    for (const p of MATRIX_PRESETS) {
      expect(validateMatrix(p.cells)).toEqual([]);
      expect(matrixSummary(p.cells).points).toBe(10);
    }
    expect(validateMatrix([{ ...cell('A', 0) }])[0]).toContain('số câu');
    expect(validateMatrix([])).toHaveLength(1);
  });

  it('xếp phần theo dạng câu, dễ trước khó sau', () => {
    const cells: MatrixCell[] = [
      { topic: null, type: 'ESSAY', level: 'VD', count: 1, points: 1 },
      { topic: null, type: 'SINGLE_CHOICE', level: 'VD', count: 1, points: 1 },
      { topic: null, type: 'SINGLE_CHOICE', level: 'NB', count: 1, points: 1 },
    ];
    expect(matrixOrder(cells)).toEqual([2, 1, 0]);
  });
});

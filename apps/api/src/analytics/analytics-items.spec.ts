import type { AssessmentQuestion } from '@teacheros/shared';
import { analyzeItems, type OnlineResultLike } from './analytics-items';

const Q: AssessmentQuestion[] = [
  { id: 'q1', type: 'SINGLE_CHOICE', prompt: 'Thiết bị vào?', points: 1, options: ['Màn hình', 'Bàn phím', 'Loa', 'Máy in'], answer: 1 },
  { id: 'q2', type: 'TRUE_FALSE', prompt: 'Xét vòng lặp', points: 1, statements: [{ text: 'Chạy 4 lần', answer: true }, { text: 's = 15', answer: false }] },
  { id: 'q3', type: 'SHORT_ANSWER', prompt: 'Viết tắt bộ xử lý trung tâm', points: 1, accepted: ['CPU'] },
  { id: 'q4', type: 'ESSAY', prompt: 'Trình bày…', points: 2 },
];

/** Tạo một lượt làm: đáp án + điểm từng câu. */
function sub(a1: number | null, tf: (boolean | null)[], a3: string, essay: number | null): OnlineResultLike {
  const s1 = a1 === 1 ? 1 : 0;
  const s2 = tf.filter((v, i) => v === [true, false][i]).length === 2 ? 1 : tf.filter((v, i) => v === [true, false][i]).length === 1 ? 0.25 : 0;
  const s3 = a3.trim().toUpperCase() === 'CPU' ? 1 : 0;
  return {
    answers: { q1: a1, q2: tf, q3: a3, q4: 'bài làm' },
    items: {
      q1: { auto: s1, correct: s1 === 1, max: 1 },
      q2: { auto: s2, correct: s2 === 1, max: 1 },
      q3: { auto: s3, correct: s3 === 1, max: 1 },
      q4: { auto: null, correct: null, max: 2, manual: essay },
    },
  };
}

describe('phân tích từng câu (item analysis)', () => {
  const results = [
    sub(1, [true, false], 'CPU', 2),
    sub(1, [true, false], 'cpu', 2),
    sub(1, [true, true], 'CPU', 1.5),
    sub(1, [true, false], 'CPU', 1),
    sub(0, [true, true], 'RAM', 1),
    sub(2, [false, true], 'ram', 0.5),
    sub(0, [null, null], '', 0),
    sub(3, [false, true], 'ROM', null), // tự luận chưa chấm
  ];
  const { items, types, answered } = analyzeItems(Q, results);
  const [q1, q2, q3, q4] = items;

  it('đếm số lượt và phân loại đúng/sai/bỏ trống', () => {
    expect(answered).toBe(8);
    expect(q1).toMatchObject({ responses: 8, correct: 4, wrong: 4, blank: 0 });
    expect(q3).toMatchObject({ correct: 4, wrong: 3, blank: 1 });
    expect(q2.blank).toBe(1);
    expect(q2).toMatchObject({ correct: 3, partial: 2, wrong: 2 });
  });

  it('độ khó và độ phân biệt', () => {
    expect(q1.p).toBe(0.5);
    expect(q1.d).toBeGreaterThan(0.5); // nhóm điểm cao chọn đúng, nhóm thấp chọn sai
    expect(q1.difficulty).toBe('GOOD');
  });

  it('phân tích phương án nhiễu của câu trắc nghiệm', () => {
    expect(q1.options!.map((o) => o.count)).toEqual([2, 4, 1, 1]);
    expect(q1.options!.find((o) => o.correct)!.label).toBe('B');
  });

  it('tỉ lệ đúng từng ý Đúng/Sai', () => {
    expect(q2.statements!.map((s) => s.rightRate)).toEqual([71.4, 42.9]);
  });

  it('câu trả lời sai hay gặp (không phân biệt hoa thường)', () => {
    expect(q3.commonWrong[0]).toEqual({ answer: 'ram', count: 2 });
  });

  it('câu tự luận chưa chấm không làm sai thống kê', () => {
    expect(q4.pending).toBe(1);
    expect(q4.responses).toBe(7);
    expect(q4.avgPoints).toBe(1.14);
    expect(types.map((t) => t.type)).toEqual(['SINGLE_CHOICE', 'TRUE_FALSE', 'SHORT_ANSWER', 'ESSAY']);
  });
});

import { noteParts, noteStarts, validateQuestions, type AssessmentQuestion } from '@teacheros/shared';

const q = (id: string, section: string, note?: string, extra: Partial<AssessmentQuestion> = {}) =>
  ({ id, type: 'ESSAY', prompt: id, points: 1, section, note, ...extra }) as AssessmentQuestion;

describe('khung chú thích: của phần và riêng của câu', () => {
  const qs = [q('a', 'PHẦN I', 'Ngữ pháp phần\n---\nTừ vựng câu 1'), q('b', 'PHẦN I', 'Từ vựng câu 2'), q('c', 'PHẦN II', 'Một khung')];
  const starts = noteStarts(qs);

  it('câu mở đầu phần', () => {
    expect([...starts]).toEqual(['a', 'c']);
  });

  it('câu mở đầu phần có ≥2 khung: khung đầu là của phần', () => {
    expect(noteParts(qs[0], starts.has('a'))).toEqual({ section: ['Ngữ pháp phần'], question: ['Từ vựng câu 1'] });
    expect(noteParts(qs[1], starts.has('b'))).toEqual({ section: [], question: ['Từ vựng câu 2'] });
    // Chỉ một khung: coi là chú thích câu (thầy cô đánh dấu được bằng noteSection)
    expect(noteParts(qs[2], starts.has('c'))).toEqual({ section: [], question: ['Một khung'] });
  });

  it('noteSection ghi đè cách tự nhận biết', () => {
    expect(noteParts({ ...qs[2], noteSection: 1 }, true)).toEqual({ section: ['Một khung'], question: [] });
    expect(noteParts({ ...qs[0], noteSection: 0 }, true).question).toHaveLength(2);
  });
});

describe('vị trí khung chú thích', () => {
  it('nhận trên (mặc định), giữa, dưới; từ chối giá trị lạ', () => {
    for (const notePos of [undefined, 'middle', 'below'] as const) expect(validateQuestions([q('a', '', 'x', { notePos })])).toEqual([]);
    expect(validateQuestions([q('a', '', 'x', { notePos: 'left' as never })]).join(' ')).toMatch(/vị trí khung chú thích/);
  });
});

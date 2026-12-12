import { gradeGame, parseFillText, scrambleWord, validateGameData } from '@teacheros/shared';

describe('Chấm điểm trò chơi học tập', () => {
  it('Đố vui: đúng 2/4 → 5 điểm, bỏ trống tính sai', () => {
    const data = {
      items: [
        { prompt: 'a', options: ['x', 'y'], answer: 0 },
        { prompt: 'b', options: ['x', 'y'], answer: 1 },
        { prompt: 'c', options: ['x', 'y'], answer: 1 },
        { prompt: 'd', options: ['x', 'y'], answer: 0 },
      ],
    };
    const r = gradeGame('QUIZ', data, [0, 1, 0, null]);
    expect(r.score).toBe(5);
    expect(r.correct).toBe(2);
    expect(r.items[3].given).toBe('(bỏ trống)');
  });

  it('Đúng/Sai', () => {
    const r = gradeGame('TRUE_FALSE', { items: [{ statement: 's', answer: false }, { statement: 't', answer: true }] }, [false, false]);
    expect(r.correct).toBe(1);
  });

  it('Ghép đôi: chỉ số vế phải phải trùng vế trái', () => {
    const pairs = [{ left: 'A', right: '1' }, { left: 'B', right: '2' }, { left: 'C', right: '3' }];
    expect(gradeGame('MATCHING', { pairs }, [0, 1, 2]).score).toBe(10);
    expect(gradeGame('MATCHING', { pairs }, [1, 0, 2]).correct).toBe(1);
  });

  it('Điền khuyết: không phân biệt hoa thường, chấp nhận nhiều cách viết', () => {
    const data = { items: [{ text: 'Đơn vị nhỏ nhất là [bit]; bộ nhớ trong là [RAM|bộ nhớ trong].' }] };
    const r = gradeGame('FILL_BLANK', data, [['  BIT ', 'Bộ  nhớ trong']]);
    expect(r.correct).toBe(2);
    expect(r.total).toBe(2);
  });

  it('Ô chữ: bỏ khoảng trắng khi so sánh', () => {
    expect(gradeGame('SCRAMBLE', { items: [{ word: 'HE DIEU HANH', hint: 'h' }] }, ['hedieuhanh']).score).toBe(10);
  });

  it('Sắp xếp: phải đúng toàn bộ thứ tự', () => {
    const data = { items: [{ prompt: 'p', steps: ['a', 'b', 'c'] }] };
    expect(gradeGame('ORDERING', data, [[0, 1, 2]]).score).toBe(10);
    expect(gradeGame('ORDERING', data, [[1, 0, 2]]).score).toBe(0);
  });

  it('Lật thẻ: hoàn thành với ít lượt được điểm tối đa, nhiều lượt bị trừ, không vượt số cặp', () => {
    const pairs = Array.from({ length: 4 }, (_, i) => ({ left: `${i}`, right: `${i}` }));
    expect(gradeGame('MEMORY', { pairs }, { moves: 6, matched: 4 }).score).toBe(10);
    expect(gradeGame('MEMORY', { pairs }, { moves: 16, matched: 4 }).score).toBe(8);
    expect(gradeGame('MEMORY', { pairs }, { moves: 1, matched: 99 }).correct).toBe(4);
    expect(gradeGame('MEMORY', { pairs }, { moves: 0, matched: 0 }).score).toBe(0);
  });

  it('Dữ liệu trả lời rác không làm lỗi máy chủ', () => {
    expect(gradeGame('QUIZ', { items: [{ prompt: 'a', options: ['x', 'y'], answer: 0 }] }, 'abc').score).toBe(0);
    expect(gradeGame('FILL_BLANK', { items: [{ text: '[a]' }] }, null).score).toBe(0);
  });
});

describe('Kiểm tra nội dung trò chơi', () => {
  it('báo lỗi câu chưa chọn đáp án và mục trống', () => {
    const errs = validateGameData('QUIZ', { items: [{ prompt: '', options: ['a'], answer: 3 }] });
    expect(errs.length).toBeGreaterThanOrEqual(2);
  });
  it('chấp nhận dữ liệu hợp lệ', () => {
    expect(validateGameData('FLASHCARDS', { cards: [{ front: 'a', back: 'b' }] })).toEqual([]);
  });
  it('điền khuyết phải có [chỗ trống]', () => {
    expect(validateGameData('FILL_BLANK', { items: [{ text: 'không có chỗ trống' }] })).not.toEqual([]);
  });
  it('mẫu không tồn tại', () => {
    expect(validateGameData('XYZ' as never, {})).toEqual(['Mẫu trò chơi không hợp lệ']);
  });
});

describe('Tiện ích', () => {
  it('parseFillText', () => {
    expect(parseFillText('A [x] B [y]')).toEqual({ parts: ['A ', ' B ', ''], blanks: ['x', 'y'] });
  });
  it('scrambleWord giữ nguyên bộ chữ cái', () => {
    const s = scrambleWord('modem');
    expect([...s].sort().join('')).toBe('DEMMO');
  });
});

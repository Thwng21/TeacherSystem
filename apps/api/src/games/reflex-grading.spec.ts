import { gameItemCount, gradeGame, GAME_TEMPLATE_INFO, isPairLike, isQuizLike, stripAccents, typedAnswerAccepts, validateGameData } from '@teacheros/shared';

const quiz = { secondsPerItem: 12, items: [{ prompt: 'a', options: ['x', 'y', 'z'], answer: 1 }, { prompt: 'b', options: ['p', 'q'], answer: 0 }] };
const pairs = { secondsPerItem: 15, pairs: [{ left: 'CPU', right: 'Xử lý' }, { left: 'RAM', right: 'Bộ nhớ tạm' }, { left: 'Loa', right: 'Âm thanh' }] };

describe('trò chơi phản xạ', () => {
  it.each(['BALLOONS', 'RAIN', 'WHACK'] as const)('%s chấm như trắc nghiệm theo lựa chọn đầu tiên', (t) => {
    expect(isQuizLike(t)).toBe(true);
    expect(validateGameData(t, quiz)).toEqual([]);
    const r = gradeGame(t, quiz, [1, null]);
    expect(r.correct).toBe(1);
    expect(r.score).toBe(5);
    expect(r.items[1].given).toBe('(bỏ trống)');
    expect(GAME_TEMPLATE_INFO[t].name).toBeTruthy();
  });

  it('Truy tìm chấm theo cặp, cần ≥3 cặp và thẻ không trùng', () => {
    expect(isPairLike('SPOT')).toBe(true);
    expect(gameItemCount('SPOT', pairs)).toBe(3);
    expect(validateGameData('SPOT', pairs)).toEqual([]);
    expect(gradeGame('SPOT', pairs, [0, 2, null]).correct).toBe(1);
    expect(validateGameData('SPOT', { pairs: pairs.pairs.slice(0, 2) })).toContain('Cần ít nhất 3 mục');
    expect(validateGameData('SPOT', { pairs: [...pairs.pairs, { left: 'X', right: 'xử lý' }] }).join(' ')).toMatch(/trùng/);
  });

  it('dữ liệu bậy không làm hỏng chấm điểm', () => {
    expect(gradeGame('BALLOONS', quiz, 'abc').score).toBe(0);
    expect(gradeGame('SPOT', pairs, { x: 1 }).score).toBe(0);
  });
});

describe('Trả lời nhanh (tự gõ)', () => {
  const data = { secondsPerItem: 20, items: [{ prompt: 'Thiết bị gõ chữ?', answer: 'Bàn phím|keyboard' }, { prompt: '1 byte = ? bit', answer: '8' }, { prompt: 'Bộ nhớ tạm?', answer: 'RAM' }] };

  it('chấp nhận nhiều cách viết, không phân biệt hoa thường, bỏ dấu câu hai đầu', () => {
    expect(validateGameData('TYPE_ANSWER', data)).toEqual([]);
    const r = gradeGame('TYPE_ANSWER', data, ['  KEYBOARD. ', '8', '']);
    expect(r.correct).toBe(2);
    expect(r.items[0].expected).toBe('Bàn phím');
    expect(r.items[2].given).toBe('(bỏ trống)');
  });

  it('gõ không dấu chỉ đúng khi thầy cô cho phép', () => {
    expect(gradeGame('TYPE_ANSWER', data, ['ban phim']).correct).toBe(0);
    expect(gradeGame('TYPE_ANSWER', { ...data, ignoreAccents: true }, ['ban phim']).correct).toBe(1);
    expect(stripAccents('Đường truyền Ổn định')).toBe('Duong truyen On dinh');
    expect(typedAnswerAccepts('RAM|bộ nhớ trong', '“bộ nhớ trong”')).toBe(true);
    expect(typedAnswerAccepts('RAM', '')).toBe(false);
  });

  it('báo lỗi khi thiếu đáp án; dữ liệu bậy không làm hỏng chấm', () => {
    expect(validateGameData('TYPE_ANSWER', { items: [{ prompt: 'a', answer: ' | ' }] }).join(' ')).toMatch(/chưa có đáp án/);
    expect(gradeGame('TYPE_ANSWER', data, 42).score).toBe(0);
    expect(gradeGame('TYPE_ANSWER', data, [1, null, {}]).correct).toBe(0);
  });
});

describe('tốc độ và thời gian', () => {
  it('chỉ nhận tốc độ 0.5–2 và thời gian 0–600 giây', () => {
    expect(validateGameData('BALLOONS', { ...quiz, speed: 1.7 })).toEqual([]);
    expect(validateGameData('RAIN', { ...quiz, speed: 5 }).join(' ')).toMatch(/Tốc độ/);
    expect(validateGameData('WHACK', { ...quiz, speed: 'nhanh' }).join(' ')).toMatch(/Tốc độ/);
    expect(validateGameData('QUIZ', { ...quiz, secondsPerItem: 9999 }).join(' ')).toMatch(/Thời gian/);
  });
});
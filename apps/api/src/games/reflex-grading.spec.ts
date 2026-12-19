import { gameItemCount, gradeGame, GAME_TEMPLATE_INFO, isPairLike, isQuizLike, joinTokens, maskGuess, replayGuess, sentenceTokens, sortCards, stripAccents, typedAnswerAccepts, validateGameData } from '@teacheros/shared';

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

describe('Phân loại nhanh', () => {
  const data = { groups: [{ name: 'Vào', items: ['Chuột', 'Bàn phím'] }, { name: 'Ra', items: ['Loa'] }] };
  it('chấm theo nhóm của từng thẻ, đếm lần lượt qua các nhóm', () => {
    expect(validateGameData('SORT', data)).toEqual([]);
    expect(gameItemCount('SORT', data)).toBe(3);
    expect(sortCards(data.groups).map((c) => c.group)).toEqual([0, 0, 1]);
    const r = gradeGame('SORT', data, [0, 1, null]);
    expect(r.correct).toBe(1);
    expect(r.items[1].given).toBe('Bàn phím → Ra');
    expect(r.items[2].given).toBe('Loa → (bỏ trống)');
  });
  it('báo lỗi: 1 nhóm, quá 4 nhóm, thẻ trùng, nhóm trống', () => {
    expect(validateGameData('SORT', { groups: [data.groups[0]] }).join(' ')).toMatch(/ít nhất 2/);
    expect(validateGameData('SORT', { groups: Array.from({ length: 5 }, (_, i) => ({ name: `N${i}`, items: [`t${i}`] })) }).join(' ')).toMatch(/tối đa 4 nhóm/);
    expect(validateGameData('SORT', { groups: [data.groups[0], { name: 'Ra', items: ['chuột'] }] }).join(' ')).toMatch(/trùng/);
    expect(validateGameData('SORT', { groups: [data.groups[0], { name: 'Ra', items: [] }] }).join(' ')).toMatch(/ít nhất 1 thẻ/);
  });
});

describe('Đoán ô chữ', () => {
  it('đoán không dấu, dừng khi hết mạng, chấm lại từ chuỗi chữ đã bấm', () => {
    expect(replayGuess('Bàn phím', 'banphim').solved).toBe(true);
    expect(replayGuess('Bàn phím', 'xyzqwbanphim', 5).solved).toBe(false); // sai 5 lần trước khi kịp giải
    expect(replayGuess('Bàn phím', 'xyzqbanphim', 5).solved).toBe(true);
    expect(maskGuess('Bàn phím', replayGuess('Bàn phím', 'an').revealed)).toBe('_àn ____');
    const data = { lives: 3, items: [{ hint: 'gõ chữ', answer: 'Bàn phím' }, { hint: 'mạng', answer: 'Internet' }] };
    expect(validateGameData('WORD_GUESS', data)).toEqual([]);
    const r = gradeGame('WORD_GUESS', data, ['bnaphim', 'zzqint']);
    expect(r.correct).toBe(1);
    expect(r.items[1].given).toBe('Int__n_t');
    expect(validateGameData('WORD_GUESS', { items: [{ hint: 'a', answer: '?' }] }).join(' ')).toMatch(/2 chữ/);
    expect(validateGameData('WORD_GUESS', { ...data, lives: 20 }).join(' ')).toMatch(/mạng/);
  });
});

describe('Xếp câu', () => {
  it('tách mảnh theo dấu cách hoặc "/", chấm theo chữ của mảnh', () => {
    expect(sentenceTokens('I am learning to code.')).toEqual(['I', 'am', 'learning', 'to', 'code.']);
    expect(sentenceTokens('我 / 是 / 学生')).toEqual(['我', '是', '学生']);
    expect(joinTokens(['我', '是', '学生'])).toBe('我是学生');
    expect(joinTokens(['tuần tự', 'rẽ nhánh'])).toBe('tuần tự rẽ nhánh');
    const data = { items: [{ sentence: 'the cat and the dog' }, { prompt: 'x', sentence: 'a b c' }] };
    expect(validateGameData('SENTENCE', data)).toEqual([]);
    // hai mảnh "the" đổi chỗ cho nhau vẫn đúng
    const r = gradeGame('SENTENCE', data, [[3, 1, 2, 0, 4], [2, 1, 0]]);
    expect(r.correct).toBe(1);
    expect(r.items[1].given).toBe('c b a');
    expect(gradeGame('SENTENCE', data, [[0, 0, 0, 0, 0], 'x']).correct).toBe(0);
    expect(validateGameData('SENTENCE', { items: [{ sentence: 'một' }] }).join(' ')).toMatch(/2–16 mảnh/);
  });
});
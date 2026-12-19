import { gameItemCount, gradeGame, GAME_TEMPLATE_INFO, isPairLike, isQuizLike, validateGameData } from '@teacheros/shared';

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

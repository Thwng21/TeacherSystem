import { applyRun, commonRunStyle, defaultPaperLayout, noteBoxes, noteBoxRanges, normalizePaperLayout, remapRuns, replaceNoteBox, splitRuns, validatePaperLayout, wordAt } from '@teacheros/shared';

const red = { color: '#c00000' };
const note = 'Thì hiện tại đơn\n---\nTừ vựng: go, went';

describe('sửa riêng từng khung chú thích', () => {
  it('vị trí khung khớp với noteBoxes', () => {
    for (const t of [note, '', '  a \n --- \n\n---\n b  ', 'một khung'])
      expect(noteBoxRanges(t).map((r) => t.slice(r.s, r.e))).toEqual(noteBoxes(t));
  });

  it('chỉ thay khung được sửa', () => {
    expect(replaceNoteBox({ note }, 1, ' Từ mới ', true).note).toBe('Thì hiện tại đơn\n---\nTừ mới');
  });

  it('bỏ một khung: khung còn lại vẫn đúng là của phần / của câu', () => {
    expect(replaceNoteBox({ note }, 1, '', true)).toEqual({ note: 'Thì hiện tại đơn', noteSection: 1 });
    expect(replaceNoteBox({ note }, 0, '', true)).toEqual({ note: 'Từ vựng: go, went', noteSection: 0 });
    expect(replaceNoteBox({ note: 'a' }, 0, ' ', true)).toEqual({ note: undefined, noteSection: undefined });
  });
});

describe('định dạng từng chữ trong khung', () => {
  it('áp, đè, bỏ một phần', () => {
    let r = applyRun([], 4, 8, red);
    r = applyRun(r, 6, 10, { bold: true });
    expect(r).toEqual([
      { s: 4, e: 6, st: red },
      { s: 6, e: 8, st: { ...red, bold: true } },
      { s: 8, e: 10, st: { bold: true } },
    ]);
    expect(commonRunStyle(r, 4, 8)).toEqual(red);
    expect(commonRunStyle(r, 2, 8)).toEqual({});
    expect(applyRun(r, 5, 9, null)).toEqual([
      { s: 4, e: 5, st: red },
      { s: 9, e: 10, st: { bold: true } },
    ]);
    expect(applyRun(applyRun([], 0, 3, red), 3, 6, red)).toEqual([{ s: 0, e: 6, st: red }]);
  });

  it('đoạn vẽ ghép lại đủ chữ', () => {
    const t = 'abcdefghij';
    expect(splitRuns([{ s: 2, e: 4, st: red }], 1, 9).map((x) => t.slice(x.s, x.e))).toEqual(['b', 'cd', 'efghi']);
  });

  it('sửa chữ thì định dạng đi theo', () => {
    const runs = [{ s: 4, e: 7, st: red }]; // "hai" trong "một hai ba"
    const at = (to: string) => remapRuns(runs, 'một hai ba', to).map((r) => to.slice(r.s, r.e));
    expect(at('một một hai ba')).toEqual(['hai']);
    expect(at('một hai bốn')).toEqual(['hai']);
    expect(at('một bảy ba')).toEqual(['bảy']);
    expect(at('một ba')).toEqual([]);
    expect(at('xyz')).toEqual([]);
  });

  it('tìm chữ tại chỗ bấm', () => {
    const t = 'Thì hiện tại, đơn';
    expect(t.slice(...wordAt(t, 6))).toBe('hiện');
    expect(t.slice(...wordAt(t, t.length))).toBe('đơn');
  });

  it('lưu trong bố cục: làm sạch và kiểm tra', () => {
    const d = defaultPaperLayout({});
    expect(normalizePaperLayout({}, d).noteRuns).toEqual({});
    const ok = { q1: { text: 'một hai', runs: [{ s: 0, e: 3, st: { ...red, border: 'thin', align: 'left' } }, { s: 2, e: 5, st: red }, { s: 4, e: 99, st: red }] } };
    expect(normalizePaperLayout({ noteRuns: ok }, d).noteRuns).toEqual({ q1: { text: 'một hai', runs: [{ s: 0, e: 3, st: red }] } });
    expect(validatePaperLayout({ noteRuns: ok })).toEqual([]);
    expect(validatePaperLayout({ noteRuns: [] })).toHaveLength(1);
    expect(validatePaperLayout({ noteRuns: { q1: { text: 'x'.repeat(4001), runs: [] } } })).toHaveLength(1);
  });
});

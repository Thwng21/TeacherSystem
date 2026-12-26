import { buildWordMht, defaultPaperLayout, noteFrames, normalizePaperLayout, optionColumns, PAPER_FORMATS, paperGeometry, putStyles, styleAt, validatePaperLayout, type AssessmentQuestion } from '@teacheros/shared';

const d = defaultPaperLayout({});
const wordHtml = (page?: Parameters<typeof buildWordMht>[0]['page']) =>
  Buffer.from(buildWordMht({ title: 't', bodyHtml: '<p>a</p>', images: [], page }).split('\r\n\r\n')[3].replace(/\s/g, ''), 'base64').toString('utf8');

describe('khổ giấy và số cột', () => {
  it('bố cục cũ hoặc khổ lạ → A4 dọc một cột như trước', () => {
    expect(normalizePaperLayout({ school: 'A' }, d)).toMatchObject({ pageFormat: 'a4p1', columnRule: true });
    expect(normalizePaperLayout({ pageFormat: 'b5' }, d).pageFormat).toBe('a4p1');
    expect(normalizePaperLayout({ pageFormat: 'a4l3', columnRule: false }, d)).toMatchObject({ pageFormat: 'a4l3', columnRule: false });
    expect(validatePaperLayout({ ...d, pageFormat: 'a4l2' })).toEqual([]);
    expect(paperGeometry({})).toMatchObject({ w: 210, h: 297, cols: 1, colW: 178, contentH: 269 });
  });

  it('các cột, khoảng cách và lề vừa khít bề ngang tờ giấy', () => {
    for (const f of PAPER_FORMATS) {
      const g = paperGeometry({ pageFormat: f.key });
      expect(g.left + g.right + g.cols * g.colW + (g.cols - 1) * g.gap).toBeCloseTo(g.w);
      expect(g.colW).toBeGreaterThan(80);
      expect(g.colW).toBeLessThanOrEqual(178);
    }
  });

  it('cột hẹp: phương án tự xuống ít cột hơn', () => {
    const opts = ['Bàn phím', 'Chuột máy tính', 'Màn hình', 'Máy in'];
    expect(optionColumns(opts, false, 13)).toBe(4);
    expect(optionColumns(opts, false, 13, 240)).toBe(2);
    expect(optionColumns(opts, true, 13, 240)).toBe(2);
  });

  it('Word: giấy ngang, chia cột, đường kẻ giữa; không truyền khổ thì giữ A4 dọc', () => {
    const g = paperGeometry({ pageFormat: 'a4l3' });
    const html = wordHtml({ ...g, rule: true });
    expect(html).toContain('size:842pt 595.4pt');
    expect(html).toContain('mso-page-orientation:landscape; mso-columns:3 even 26pt; mso-column-separator:solid;');
    expect(wordHtml({ ...g, rule: false })).not.toContain('mso-column-separator');
    expect(wordHtml()).toContain('size:595.3pt 841.9pt; margin:');
  });
});

describe('định dạng khung chú thích theo dạng / theo câu', () => {
  const q = (id: string, section: string, note?: string) => ({ id, type: 'SHORT_ANSWER', prompt: id, points: 1, accepted: ['x'], section, note }) as unknown as AssessmentQuestion;
  // Câu mở đầu dạng 1 có hai khung: khung của dạng và khung của câu
  const qs = [q('a', 'Dạng 1', 'Của dạng\n---\nCủa câu'), q('b', 'Dạng 1', 'Câu b'), q('c', 'Dạng 2', 'Câu c'), q('d', 'Dạng 2')];

  it('phân biệt khung của dạng và khung của câu', () => {
    const f = noteFrames(qs);
    expect(f.map((x) => x.key)).toEqual(['Q:a:snote', 'Q:a:note', 'Q:b:note', 'Q:c:note']);
    expect(f.filter((x) => x.ofSection)).toHaveLength(1);
    expect(f[0].group).toBe(f[2].group);
    expect(f[0].group).not.toBe(f[3].group);
  });

  it('đề cũ: khung của dạng vẫn theo định dạng đã lưu', () => {
    expect(styleAt({ 'Q:a:note': { border: 'double' } }, 'Q:a:snote')).toEqual({ border: 'double' });
  });

  it('sửa khung của câu không kéo theo khung của dạng và ngược lại', () => {
    const s = putStyles({ 'Q:a:note': { border: 'double' } }, ['Q:a:note'], qs, () => ({ border: 'dashed' }));
    expect(styleAt(s, 'Q:a:note')).toEqual({ border: 'dashed' });
    expect(styleAt(s, 'Q:a:snote')).toEqual({ border: 'double' });
    const cleared = putStyles(s, ['Q:a:snote'], qs, () => null);
    expect(styleAt(cleared, 'Q:a:snote')).toEqual({ border: 'thin' });
    expect(styleAt(cleared, 'Q:a:note')).toEqual({ border: 'dashed' });
    expect(putStyles({ 'Q:b:note': { border: 'dashed' } }, ['Q:b:note'], qs, () => null)).toEqual({});
  });

  it('chỉ đổi viền, giữ định dạng khác của từng khung; lưu lại không mất', () => {
    const s = putStyles({ 'Q:b:note': { bg: '#fff2cc' } }, ['Q:b:note', 'Q:c:note'], qs, (c) => ({ ...c, border: 'thick' }));
    expect(s).toEqual({ 'Q:b:note': { bg: '#fff2cc', border: 'thick' }, 'Q:c:note': { border: 'thick' } });
    const kept = { 'Q:a:snote': { border: 'dotted' } };
    expect(normalizePaperLayout({ styles: kept }, d).styles).toEqual(kept);
  });
});

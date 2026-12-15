import { buildExamQuestions, defaultPaperLayout, fillDrafts, findExamTemplate, normalizePaperLayout, parseAssessmentText } from '@teacheros/shared';

describe('Phiếu bài tập HSK theo bài (5 dạng)', () => {
  const t = findExamTemplate('hsk-phieu-bt')!;
  const qs = buildExamQuestions(t.blocks, { restart: t.layout?.restartNumbering, start: t.layout?.startNumber, sectionTotals: t.sectionTotals });

  it('khung đề: 5 dạng × 10 câu, thang 10', () => {
    expect(qs).toHaveLength(50);
    expect(qs.reduce((s, q) => s + q.points, 0)).toBeCloseTo(10);
    expect(new Set(qs.map((q) => q.section)).size).toBe(5);
  });

  it('nội dung mẫu Bài 1 điền đủ 50 câu khung, đúng dạng, có đáp án', () => {
    const r = parseAssessmentText(t.sample!.text);
    expect(r.warnings).toEqual([]);
    expect(r.questions).toHaveLength(50);
    const f = fillDrafts(qs, r.questions, { headings: r.headings, answered: r.answered });
    expect(f).toMatchObject({ replaced: 50, added: 0 });
    const out = f.questions;
    expect(out.every((q) => !q.draft)).toBe(true);
    expect(out.map((q) => q.type)).toEqual(qs.map((q) => q.type));
    expect(out.map((q) => q.section)).toEqual(qs.map((q) => q.section));
    // Dạng 1: điền từ, nhiều cách đúng; lời dẫn "Từ vựng cho sẵn" giữ ở câu đầu
    expect(out[0]).toMatchObject({ type: 'SHORT_ANSWER', accepted: ['接'] });
    expect(out[0].intro).toContain('请, 让, 叫');
    expect(out[2]).toMatchObject({ accepted: ['让', '叫'] });
    // Dạng 3: trắc nghiệm, câu 2 đáp án D kèm giải thích
    expect(out[21]).toMatchObject({ type: 'SINGLE_CHOICE', answer: 3 });
    expect(out[21].explain).toContain('ly hợp');
    // Dạng 4, 5: câu viết, câu mẫu nằm ở hướng dẫn chấm; nhãn [Tự luận] không còn trong đề
    expect(out[30]).toMatchObject({ type: 'ESSAY', prompt: 'Cô ấy đã mời chúng tôi ăn vịt quay Bắc Kinh.', guide: '她请我们吃了北京烤鸭。' });
    expect(out[49]).toMatchObject({ type: 'ESSAY', prompt: '真不好意思，我是迟到了。' });
  });

  it('bố cục: phiếu bài tập màu; đề HSK dùng phiếu tô 答题卡, kể cả đề HSK tạo từ trước', () => {
    const d = defaultPaperLayout({});
    expect(normalizePaperLayout(t.layout, d)).toMatchObject({ paperStyle: 'worksheet', sheetStyle: 'standard', subtitle: 'ÔN TẬP NGỮ PHÁP & TỪ VỰNG CHUYÊN SÂU' });
    expect(normalizePaperLayout(findExamTemplate('hsk2')!.layout, d).sheetStyle).toBe('hsk');
    expect(normalizePaperLayout({ examTemplate: 'hsk3' }, d).sheetStyle).toBe('hsk');
    expect(normalizePaperLayout({ examTemplate: 'hsk3', sheetStyle: 'standard' }, d).sheetStyle).toBe('standard');
    expect(normalizePaperLayout({ paperStyle: 'xyz', sheetStyle: 'abc' }, d)).toMatchObject({ paperStyle: 'exam', sheetStyle: 'standard' });
  });
});

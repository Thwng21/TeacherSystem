import { buildExamQuestions, EXAM_TEMPLATES, examAiPrompt, fillDrafts, findExamTemplate, noteBoxes, parseAssessmentText, sectionRuns } from '@teacheros/shared';

/** Phần ví dụ định dạng trong prompt (giống câu trả lời của AI). */
const exampleOf = (p: string) => p.split('=== BẮT ĐẦU VÍ DỤ ===')[1].split('=== HẾT VÍ DỤ ===')[0];

const build = (key: string) => {
  const t = findExamTemplate(key)!;
  return buildExamQuestions(t.blocks, { restart: t.layout?.restartNumbering, start: t.layout?.startNumber, sectionTotals: t.sectionTotals });
};
const promptOf = (key: string) => {
  const t = findExamTemplate(key)!;
  return examAiPrompt(build(key), { templateName: t.name, basis: t.basis, examName: t.examName, subject: t.subject, minutes: t.minutes, totalPoints: t.totalPoints, restart: t.layout?.restartNumbering, start: t.layout?.startNumber });
};

describe('Prompt cho AI theo mẫu đề', () => {
  it.each(EXAM_TEMPLATES.map((t) => t.key))('%s: prompt nêu đủ các phần và ví dụ trong prompt nhập lại được vào đúng phần', (key) => {
    const qs = build(key);
    const p = promptOf(key);
    for (const [s] of sectionRuns(qs)) if (qs[s].section) expect(p).toContain(`[Phần] ${qs[s].section}`);
    expect(p).toContain(`đủ ${qs.length} câu`);
    // "Câu trả lời của AI" giống phần ví dụ → nhập lại được, câu vào đúng phần
    const sample = exampleOf(p);
    const r = parseAssessmentText(sample);
    expect(r.questions.length).toBeGreaterThan(0);
    const f = fillDrafts(qs, r.questions, { headings: r.headings, answered: r.answered });
    expect(f.added).toBe(0);
    expect(f.replaced).toBe(r.questions.length);
  });

  it.each(EXAM_TEMPLATES.map((t) => t.key))('%s: bat ca khung phan + khung cau, vi du nhap lai van dung, cau nao cung co khung', (key) => {
    const qs = build(key);
    const p = examAiPrompt(qs, { notes: { section: true, question: true } });
    const r = parseAssessmentText(exampleOf(p));
    expect(r.questions.length).toBeGreaterThan(0);
    expect(r.questions.every((q) => noteBoxes(q.note).length >= 1)).toBe(true);
    const f = fillDrafts(qs, r.questions, { headings: r.headings, answered: r.answered });
    expect(f.added).toBe(0);
  });

  it('chủ đề thầy cô nhập được đưa vào prompt; chưa nhập thì có chỗ để điền', () => {
    const qs = build('dk-15p');
    expect(examAiPrompt(qs, { topic: 'Phân số' })).toContain('Chủ đề / phạm vi kiến thức: Phân số');
    expect(examAiPrompt(qs)).toContain('[Thầy cô ghi chủ đề');
  });
});

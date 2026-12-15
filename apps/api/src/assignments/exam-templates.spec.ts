import {
  buildExamQuestions,
  blockCount,
  EXAM_TEMPLATES,
  examBlueprint,
  examGroups,
  examVersion,
  isSectioned,
  questionNumbers,
  validateQuestions,
  type SingleChoiceQ,
} from '@teacheros/shared';

const build = (key: string) => {
  const t = EXAM_TEMPLATES.find((x) => x.key === key)!;
  return { t, qs: buildExamQuestions(t.blocks, { restart: t.layout?.restartNumbering, start: t.layout?.startNumber, sectionTotals: t.sectionTotals }) };
};

describe('Mẫu đề (Tạo đề)', () => {
  it('mã mẫu không trùng', () => {
    expect(new Set(EXAM_TEMPLATES.map((t) => t.key)).size).toBe(EXAM_TEMPLATES.length);
  });

  it.each(EXAM_TEMPLATES.map((t) => [t.key]))('%s sinh đề khung hợp lệ', (key) => {
    const { t, qs } = build(key);
    expect(qs.length).toBe(t.blocks.reduce((n, b) => n + blockCount(b), 0));
    expect(validateQuestions(qs)).toEqual([]);
    expect(qs.every((q) => q.draft)).toBe(true);
    // Mọi ký hiệu {from}/{to} đã được thay
    expect(qs.some((q) => /\{(from|to|sfrom|sto|n)\}/.test(q.intro ?? ''))).toBe(false);
    expect(isSectioned(qs)).toBe(t.blocks.some((b) => b.section || b.intro || b.groupIntro));
    // Tổng điểm thô khớp bảng tóm tắt
    const raw = qs.reduce((s, q) => s + q.points, 0);
    const bp = examBlueprint(t.blocks, t.sectionTotals).reduce((s, x) => s + x.points, 0);
    expect(raw).toBeCloseTo(bp, 1);
  });

  it('đề Việt Nam thang 10 có tổng điểm đúng 10', () => {
    for (const t of EXAM_TEMPLATES.filter((x) => x.totalPoints === 10 && x.key !== 'vstep')) {
      const { qs } = build(t.key);
      expect([t.key, Math.round(qs.reduce((s, q) => s + q.points, 0) * 100) / 100]).toEqual([t.key, 10]);
    }
  });

  it('số câu đúng chuẩn', () => {
    expect(build('thpt-toan').qs).toHaveLength(22);
    expect(build('thpt-khtn').qs).toHaveLength(28);
    expect(build('thpt-xh').qs).toHaveLength(28);
    expect(build('thpt-anh').qs).toHaveLength(40);
    expect(build('ielts-listening').qs).toHaveLength(40);
    expect(build('ielts-reading-ac').qs).toHaveLength(40);
    expect(build('ielts-reading-gt').qs).toHaveLength(40);
    expect(build('toeic-lr').qs).toHaveLength(200);
    expect(build('hsk1').qs).toHaveLength(40);
    expect(build('hsk2').qs).toHaveLength(60);
    expect(build('hsk3').qs).toHaveLength(80);
    expect(build('hsk4').qs).toHaveLength(100);
    expect(build('hsk5').qs).toHaveLength(100);
    expect(build('hsk6').qs).toHaveLength(101);
    expect(build('vstep').qs).toHaveLength(77);
    expect(build('cam-a2').qs).toHaveLength(57);
    expect(build('cam-b1').qs).toHaveLength(59);
  });

  it('THPT đánh số lại từng phần và ghi đúng "từ câu … đến câu …"', () => {
    const { qs } = build('thpt-toan');
    const groups = examGroups(qs);
    expect(groups.map((g) => g.questions.length)).toEqual([12, 4, 6]);
    expect(groups[1].questions[0].intro).toContain('từ câu 1 đến câu 4');
    const nums = questionNumbers(qs, true);
    expect(nums.get(groups[2].questions[5].id)).toBe(6);
  });

  it('TOEIC: nhóm câu hội thoại và đánh số Reading từ 101', () => {
    const { qs } = build('toeic-lr');
    expect(qs[31].intro).toContain('Questions 32–34 refer to the following conversation.');
    const r = build('toeic-r').qs;
    expect(r[0].intro).toContain('Directions');
    expect(questionNumbers(r, false, 101).get(r[99].id)).toBe(200);
    expect(r[30].intro).toContain('Questions 131–134');
  });

  it('HSK: mỗi phần 100 điểm', () => {
    const { qs } = build('hsk4');
    const sum = (s: string) => Math.round(qs.filter((q) => q.section === s).reduce((t, q) => t + q.points, 0) * 100) / 100;
    for (const g of examGroups(qs)) expect(sum(g.title)).toBe(100);
  });

  it('đề chia phần: mã đề sau giữ thứ tự câu, không đảo TRUE/FALSE/NOT GIVEN', () => {
    const { qs } = build('ielts-reading-ac');
    const v = examVersion(qs, 1, 'seed');
    expect(v.map((q) => q.id)).toEqual(qs.map((q) => q.id));
    expect((v[0] as SingleChoiceQ).options).toEqual(['TRUE', 'FALSE', 'NOT GIVEN']);
  });
});

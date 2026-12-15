import {
  buildExamQuestions,
  draftCount,
  EXAM_TEMPLATES,
  fillDrafts,
  findExamTemplate,
  parseAssessmentText,
  sectionExample,
  sectionRuns,
  skeletonText,
  validateQuestions,
  type AssessmentQuestion,
} from '@teacheros/shared';

const build = (key: string) => {
  const t = findExamTemplate(key)!;
  return buildExamQuestions(t.blocks, { restart: t.layout?.restartNumbering, start: t.layout?.startNumber, sectionTotals: t.sectionTotals });
};

describe('Bộ đọc đề: đề tiếng Anh / tiếng Trung / có đoạn dẫn', () => {
  it('đọc nhóm câu TOEIC "Questions 32–34 refer to…" với phương án (A)…(D)', () => {
    const r = parseAssessmentText(
      [
        'Questions 32-34 refer to the following conversation.',
        'Question 32. Where most likely are the speakers?',
        '(A) At a bank',
        '(B) At a hotel',
        '(C) At a library',
        '(D) At a station',
        'Answer: B',
        'Question 33. What does the woman ask for?',
        '(A) A map (B) A key (C) A receipt (D) A taxi',
        'Answer: C',
        '34. What will the man do next?',
        '(A) Call a manager',
        '(B) Check a list',
        '(C) Print a form',
        '(D) Open a door',
        'Answer: (A)',
      ].join('\n'),
    );
    expect(r.questions).toHaveLength(3);
    expect(r.questions[0].intro).toBe('Questions 32-34 refer to the following conversation.');
    expect(r.questions[1].intro).toBeUndefined();
    expect(r.questions.map((q) => (q.type === 'SINGLE_CHOICE' ? q.answer : -1))).toEqual([1, 2, 0]);
    expect(r.questions[1].type === 'SINGLE_CHOICE' && r.questions[1].options).toEqual(['A map', 'A key', 'A receipt', 'A taxi']);
  });

  it('bài đọc giữa hai nhóm câu thành đoạn dẫn của câu kế tiếp, không dính vào phương án', () => {
    const r = parseAssessmentText(
      [
        'Question 1. Choose the word whose underlined part differs.',
        'A. cat',
        'B. hat',
        'C. cake',
        'D. bat',
        'Answer: C',
        'Read the following passage and mark the letter A, B, C or D.',
        'Tom lives in a small village. He walks to school every day.',
        'Question 2. Where does Tom live?',
        'A. In a city',
        'B. In a village',
        'Answer: B',
      ].join('\n'),
    );
    expect(r.questions).toHaveLength(2);
    expect(r.questions[0].type === 'SINGLE_CHOICE' && r.questions[0].options[3]).toBe('bat');
    expect(r.questions[1].intro).toContain('Tom lives in a small village');
  });

  it('đọc "第1题" và "答案："', () => {
    const r = parseAssessmentText(['第1题 他是哪国人？', 'A. 中国人', 'B. 美国人', 'C. 日本人', '答案：B', '第2题 你叫什么名字？', 'A. 我叫大卫', 'B. 我八岁', 'C. 我是学生', '答案：A'].join('\n'));
    expect(r.questions).toHaveLength(2);
    expect(r.questions.map((q) => (q.type === 'SINGLE_CHOICE' ? q.answer : -1))).toEqual([1, 0]);
  });

  it('dòng [Phần] và [Đoạn dẫn] được nhận ra', () => {
    const r = parseAssessmentText(['[Phần] PART 5 – INCOMPLETE SENTENCES', '[Đoạn dẫn]', 'Directions: choose the best answer.', 'Question 101. He ____ here.', '(A) work (B) works (C) working (D) worked', 'Answer: B'].join('\n'));
    expect(r.questions).toHaveLength(1);
    expect(r.headings).toEqual(['PART 5 – INCOMPLETE SENTENCES']);
    expect(r.questions[0].intro).toBe('Directions: choose the best answer.');
  });

  it('đề tiếng Việt thường vẫn không sinh đoạn dẫn từ lời dặn của phần', () => {
    const r = parseAssessmentText(
      ['PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.', 'Thí sinh trả lời từ câu 1 đến câu 2.', 'Câu 1. 1 + 1 = ?', 'A. 1', 'B. 2', 'Đáp án: B', 'Câu 2. 2 + 2 = ?', 'A. 4', 'B. 5', 'Đáp án: A'].join('\n'),
    );
    expect(r.questions).toHaveLength(2);
    expect(r.questions.every((q) => !q.intro)).toBe(true);
  });
});

describe('Điền câu vào đề khung', () => {
  it('IELTS: chỉ ghi "Answer: NOT GIVEN" → giữ phương án TRUE/FALSE/NOT GIVEN, chọn đúng đáp án', () => {
    const qs = build('ielts-reading-ac');
    const tfng = qs.findIndex((q) => q.type === 'SINGLE_CHOICE' && q.options.join() === 'TRUE,FALSE,NOT GIVEN');
    expect(tfng).toBeGreaterThanOrEqual(0);
    const r = parseAssessmentText(['Question 1. The writer grew up in London.', 'Answer: NG', 'Question 2. The book was a success.', 'Answer: TRUE'].join('\n'));
    const f = fillDrafts(qs, r.questions, { answered: r.answered, onlyRun: tfng });
    const [s] = sectionRuns(qs).find(([a, b]) => tfng >= a && tfng <= b)!;
    const a = f.questions[s];
    expect(f.replaced).toBe(2);
    expect(a.type === 'SINGLE_CHOICE' && a.options).toEqual(['TRUE', 'FALSE', 'NOT GIVEN']);
    expect(a.type === 'SINGLE_CHOICE' && a.answer).toBe(2);
    expect(a.draft).toBeUndefined();
    expect(a.points).toBe(qs[s].points);
    expect(a.section).toBe(qs[s].section);
  });

  it('TOEIC Part 1: phương án chỉ chữ cái, chỉ cần ghi đáp án', () => {
    const qs = build('toeic-lr');
    const r = parseAssessmentText(['Question 1.', 'Answer: C', 'Question 2.', 'Answer: A'].join('\n'));
    const f = fillDrafts(qs, r.questions, { answered: r.answered, onlyRun: 0 });
    expect(f.replaced).toBe(2);
    expect(f.questions[0].type === 'SINGLE_CHOICE' && f.questions[0].answer).toBe(2);
    expect(f.questions[0].prompt).toBe(qs[0].prompt);
    expect(f.questions).toHaveLength(qs.length);
  });

  it('khung cả đề chưa soạn gì tải lên lại → không thay câu nào', () => {
    for (const key of ['thpt-toan', 'ielts-reading-ac', 'toeic-lr', 'hsk3', 'dk-7991', 'thpt-van']) {
      const qs = build(key);
      const r = parseAssessmentText(skeletonText(qs));
      expect(r.questions.length).toBe(qs.length);
      const f = fillDrafts(qs, r.questions, { headings: r.headings, answered: r.answered });
      expect({ key, replaced: f.replaced, added: f.added }).toEqual({ key, replaced: 0, added: 0 });
      expect(draftCount(f.questions)).toBe(qs.length);
    }
  });

  it('khung cả đề: câu có [Phần] được đưa đúng phần dù thứ tự phần trong file bị đảo', () => {
    const qs = build('thpt-toan');
    const runs = sectionRuns(qs);
    const p3 = qs[runs[2][0]].section!;
    const p1 = qs[runs[0][0]].section!;
    const text = [`[Phần] ${p3}`, 'Câu 1 [Trả lời ngắn]. Tính 2 + 3.', 'Đáp án: 5', `[Phần] ${p1}`, 'Câu 1. 1 + 1 = ?', 'A. 1', 'B. 2', 'C. 3', 'D. 4', 'Đáp án: B'].join('\n');
    const r = parseAssessmentText(text);
    const f = fillDrafts(qs, r.questions, { headings: r.headings, answered: r.answered });
    expect(f.replaced).toBe(2);
    expect(f.questions[runs[0][0]].prompt).toBe('1 + 1 = ?');
    expect(f.questions[runs[2][0]].type).toBe('SHORT_ANSWER');
    expect(f.questions[runs[2][0]].prompt).toBe('Tính 2 + 3.');
    expect(f.questions[runs[2][0]].points).toBe(qs[runs[2][0]].points);
  });

  it('câu dư được thêm vào cuối đúng phần', () => {
    const qs = build('dk-15p');
    const text = Array.from({ length: 12 }, (_, i) => `Câu ${i + 1}. Hỏi ${i + 1}?\nA. x\nB. y\nĐáp án: A`).join('\n');
    const r = parseAssessmentText(text);
    const f = fillDrafts(qs, r.questions, { answered: r.answered, onlyRun: 0 });
    expect(f.replaced).toBe(10);
    expect(f.added).toBe(2);
    expect(f.questions).toHaveLength(12);
    expect(draftCount(f.questions)).toBe(0);
  });

  it.each(EXAM_TEMPLATES.map((t) => t.key))('%s: mẫu soạn của từng phần đọc được và điền vào đúng phần', (key) => {
    const qs = build(key);
    for (const [s, e] of sectionRuns(qs)) {
      const run = qs.slice(s, e + 1);
      const sample = sectionExample(run, s + 1);
      const r = parseAssessmentText(sample);
      expect(r.questions.length).toBeGreaterThan(0);
      const f = fillDrafts(qs, r.questions, { answered: r.answered, onlyRun: s });
      // Mọi câu ví dụ đều thay được câu khung (không thêm câu dư, không bỏ qua)
      expect({ section: run[0].section, replaced: f.replaced, added: f.added }).toEqual({ section: run[0].section, replaced: r.questions.length, added: 0 });
      expect(validateQuestions(f.questions.filter((q) => !q.draft) as AssessmentQuestion[])).toEqual([]);
    }
  });
});

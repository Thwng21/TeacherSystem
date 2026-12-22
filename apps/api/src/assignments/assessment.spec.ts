import {
  applyPaperTemplate,
  buildWordMht,
  toBase64,
  planPoints,
  splitPoints,
  defaultPaperLayout,
  editStyleCss,
  examAiPrompt,
  addNoteSamples,
  noteBoxes,
  buildExamQuestions,
  skeletonText,
  parseAssessment,
  textToParagraphs,
  examParts,
  examVersion,
  normalizePaperLayout,
  validatePaperLayout,
  gradeQuestion,
  gradeRubric,
  gradeSheet,
  parseBlanks,
  parseScratchProjectId,
  scaleScore,
  toPublicQuestions,
  trueFalseRatio,
  validatePractice,
  validateQuestions,
  type AssessmentQuestion,
} from '@teacheros/shared';
import { officialSubmission } from './assignments.service';
import { termAverage } from './term-grades';

const Q: AssessmentQuestion[] = [
  { id: 'a', type: 'SINGLE_CHOICE', prompt: 'CPU là gì?', options: ['Bộ nhớ', 'Bộ xử lý', 'Màn hình'], answer: 1, points: 1 },
  { id: 'b', type: 'MULTIPLE_CHOICE', prompt: 'Thiết bị vào?', options: ['Chuột', 'Loa', 'Bàn phím', 'Máy in'], answers: [0, 2], points: 2 },
  {
    id: 'c',
    type: 'TRUE_FALSE',
    prompt: 'Về mạng máy tính',
    statements: [
      { text: 'Internet là mạng toàn cầu', answer: true },
      { text: 'Wi-Fi cần dây cáp', answer: false },
      { text: 'Router định tuyến gói tin', answer: true },
      { text: 'LAN rộng hơn WAN', answer: false },
    ],
    points: 1,
  },
  { id: 'd', type: 'FILL_BLANK', prompt: '', text: '[RAM|bộ nhớ trong] mất dữ liệu khi tắt máy, còn [ROM] thì không.', points: 2 },
  { id: 'e', type: 'SHORT_ANSWER', prompt: '1 byte = ? bit', accepted: ['8', 'tám'], points: 1 },
  { id: 'f', type: 'ESSAY', prompt: 'Nêu cách phòng tránh virus', points: 3 },
];

describe('Chấm bài kiểm tra trực tuyến', () => {
  it('kiểm tra dữ liệu câu hỏi hợp lệ', () => {
    expect(validateQuestions(Q)).toEqual([]);
    expect(validateQuestions([{ ...Q[0], answer: 5 }])).toHaveLength(1);
    expect(validateQuestions([{ id: 'x', type: 'FILL_BLANK', prompt: '', text: 'không có chỗ trống', points: 1 }])[0]).toMatch(/chỗ trống/);
    expect(validateQuestions([Q[0], Q[0]])[0]).toMatch(/trùng mã/);
  });

  it('một đáp án / nhiều đáp án (chọn sai bị trừ, không âm)', () => {
    expect(gradeQuestion(Q[0], 1).auto).toBe(1);
    expect(gradeQuestion(Q[0], 0).auto).toBe(0);
    expect(gradeQuestion(Q[1], [0, 2]).auto).toBe(2);
    expect(gradeQuestion(Q[1], [0]).auto).toBe(1);
    expect(gradeQuestion(Q[1], [0, 1]).auto).toBe(0);
    expect(gradeQuestion(Q[1], [1, 3]).auto).toBe(0);
  });

  it('Đúng/Sai 4 ý theo thang 0,1 – 0,25 – 0,5 – 1', () => {
    expect(trueFalseRatio(1, 4)).toBe(0.1);
    expect(gradeQuestion(Q[2], [true, false, true, false]).auto).toBe(1);
    expect(gradeQuestion(Q[2], [true, false, true, true]).auto).toBe(0.5);
    expect(gradeQuestion(Q[2], [true, false, false, true]).auto).toBe(0.25);
    expect(gradeQuestion(Q[2], [null, null, null, null]).auto).toBe(0);
  });

  it('điền khuyết: nhiều đáp án chấp nhận, không phân biệt hoa thường/khoảng trắng', () => {
    expect(parseBlanks(Q[3].type === 'FILL_BLANK' ? Q[3].text : '').answers).toEqual([['RAM', 'bộ nhớ trong'], ['ROM']]);
    expect(gradeQuestion(Q[3], ['  Bộ  nhớ trong ', 'rom']).auto).toBe(2);
    expect(gradeQuestion(Q[3], ['ram', 'RAM']).auto).toBe(1);
  });

  it('trả lời ngắn và tự luận', () => {
    expect(gradeQuestion(Q[4], ' Tám ').auto).toBe(1);
    expect(gradeQuestion(Q[5], 'bài viết').auto).toBeNull();
  });

  it('tổng hợp và quy đổi thang 10', () => {
    const g = gradeSheet(Q, { a: 1, b: [0, 2], c: [true, false, true, false], d: ['RAM', 'ROM'], e: '8', f: '...' });
    expect(g.earned).toBe(7);
    expect(g.maxRaw).toBe(10);
    expect(g.pendingManual).toBe(1);
    expect(scaleScore(7, 10)).toBe(7);
    expect(scaleScore(5, 7)).toBe(7.14);
  });

  it('đề gửi học sinh không chứa đáp án; xáo trộn ổn định theo hạt giống', () => {
    const pub = toPublicQuestions(Q, { shuffleOptions: true, shuffleQuestions: true, seed: 's1' });
    const json = JSON.stringify(pub);
    expect(json).not.toContain('"answer"');
    expect(json).not.toContain('"accepted"');
    expect(json).not.toContain('ROM]');
    expect(JSON.stringify(toPublicQuestions(Q, { shuffleOptions: true, shuffleQuestions: true, seed: 's1' }))).toBe(json);
    const sc = pub.find((q) => q.id === 'a');
    expect(sc && 'options' in sc ? sc.options.map((o) => o.key).sort() : []).toEqual([0, 1, 2]);
  });
});

describe('Sổ điểm', () => {
  const sub = (score: number | null, at: string, status = 'GRADED') =>
    ({ status, submittedAt: new Date(at), createdAt: new Date(at), grade: score === null ? null : { score } }) as never;

  it('lượt chính thức: điểm cao nhất, chưa chấm thì lượt mới nhất', () => {
    expect((officialSubmission([sub(6, '2026-01-01'), sub(8, '2026-01-02'), sub(7, "2026-01-03")]) as unknown as { grade: { score: number } }).grade.score).toBe(8);
    expect(officialSubmission([sub(null, '2026-01-01', 'IN_PROGRESS')])).toBeNull();
  });

  it('ĐTB học kỳ theo TT22', () => {
    const cols = [{ kind: 'TX' as const }, { kind: 'TX' as const }, { kind: 'GK' as const }, { kind: 'CK' as const }];
    // (8 + 9 + 2×7 + 3×8) / (2 + 5) = 55/7 = 7.857 → 7.9
    expect(termAverage(cols, [{ score10: 8 }, { score10: 9 }, { score10: 7 }, { score10: 8 }])).toEqual({ value: 7.9, complete: true });
    expect(termAverage(cols, [{ score10: 8 }, { score10: null }, { score10: 6 }, { score10: null }])).toEqual({ value: 7, complete: false });
  });
});

describe('Phòng thực hành', () => {
  it('nhận diện link Scratch', () => {
    expect(parseScratchProjectId('https://scratch.mit.edu/projects/123456789/')).toBe('123456789');
    expect(parseScratchProjectId('scratch.mit.edu/projects/987654/editor')).toBe('987654');
    expect(parseScratchProjectId('https://evil.com/scratch.mit.edu/projects/1234')).toBeNull();
  });

  it('chấm rubric quy về thang 10, chặn vượt điểm tiêu chí', () => {
    const rubric = [
      { criterion: 'A', points: 2 },
      { criterion: 'B', points: 3 },
    ];
    expect(gradeRubric(rubric, [2, 3])).toEqual({ raw: 5, max: 5, score: 10 });
    expect(gradeRubric(rubric, [1, 9]).raw).toBe(4);
    expect(gradeRubric(rubric, [1, 1.5]).score).toBe(5);
  });

  it('kiểm tra bài thực hành', () => {
    expect(validatePractice({ title: 'x', steps: [{ title: 'b1', instruction: '' }], rubric: [{ criterion: 'c', points: 1 }] })).toEqual([]);
    expect(validatePractice({ title: '', steps: [], rubric: [] })).toHaveLength(3);
  });
});

describe('bố cục in đề giấy', () => {
  const qs = [
    { id: 'a', type: 'SINGLE_CHOICE', prompt: 'p1', options: ['w', 'x', 'y', 'z'], answer: 2, points: 1 },
    { id: 'b', type: 'MULTIPLE_CHOICE', prompt: 'p2', options: ['k', 'l', 'm', 'n'], answers: [0, 3], points: 1 },
    { id: 'c', type: 'ESSAY', prompt: 'p3', points: 2 },
    { id: 'd', type: 'TRUE_FALSE', prompt: 'p4', statements: [{ text: 's', answer: true }], points: 1 },
  ] as unknown as Parameters<typeof examVersion>[0];

  it('mã đề sau đảo câu và phương án nhưng giữ đúng đáp án', () => {
    expect(examVersion(qs, 0, 'seed')).toBe(qs);
    for (let v = 1; v < 4; v++) {
      const out = examVersion(qs, v, 'seed');
      expect(out).toHaveLength(4);
      const a = out.find((q) => q.id === 'a') as unknown as { options: string[]; answer: number };
      expect(a.options[a.answer]).toBe('y');
      const b = out.find((q) => q.id === 'b') as unknown as { options: string[]; answers: number[] };
      expect(b.answers.map((i) => b.options[i]).sort()).toEqual(['k', 'n']);
      expect(examVersion(qs, v, 'seed')).toEqual(out);
    }
  });

  it('chia phần: trắc nghiệm → đúng/sai → tự luận', () => {
    expect(examParts(qs).map((p) => [p.roman, p.key, p.points])).toEqual([
      ['I', 'CHOICE', 2],
      ['II', 'TRUE_FALSE', 1],
      ['III', 'ESSAY', 2],
    ]);
  });

  it('bố cục đã lưu thiếu trường vẫn dùng được, giới hạn số mã đề', () => {
    const d = defaultPaperLayout({ school: 'Trường A', kind: 'CK', termName: 'Học kỳ II' });
    expect(d.examName).toBe('ĐỀ KIỂM TRA CUỐI HỌC KỲ II');
    expect(d.school).toBe('TRƯỜNG A');
    const n = normalizePaperLayout({ school: 'B', versions: 9, signers: 'x' }, d);
    expect(n.school).toBe('B');
    expect(n.versions).toBe(4);
    expect(n.signers).toEqual(d.signers);
    expect(validatePaperLayout([])).toHaveLength(1);
  });

  it('mẫu in đặt sẵn tuỳ chọn, bố cục kiểu cũ được chuyển đổi', () => {
    const d = defaultPaperLayout({ school: 'A' });
    const simple = applyPaperTemplate({ ...d, school: 'Sửa tay' }, 'simple');
    expect(simple).toMatchObject({ template: 'simple', scoreStyle: 'none', infoSbd: false, school: 'Sửa tay' });
    const sheet = applyPaperTemplate(d, 'separateSheet');
    expect(sheet).toMatchObject({ answerSheet: 'separate', bubbleStyle: 'bubbles' });
    const old = normalizePaperLayout({ showScoreBox: false, showAnswerGrid: true, showStudentInfo: false }, d);
    expect(old).toMatchObject({ scoreStyle: 'none', answerSheet: 'top', infoName: false, infoSbd: false });
    expect(normalizePaperLayout({ scoreStyle: 'xyz' }, d).scoreStyle).toBe(d.scoreStyle);
  });

  it('chữ chìm nhiều dòng, góc nghiêng và logo chìm được giới hạn hợp lệ', () => {
    const d = defaultPaperLayout({ school: 'A' });
    const n = normalizePaperLayout({ watermark: '1\n2\n3\n4\n5\n6\n7', watermarkAngle: 200, logoId: '../etc/passwd', logoPos: 'zz', logoSize: 500, logoOpacity: 0 }, d);
    expect(n.watermark.split('\n')).toHaveLength(5);
    expect(n.watermarkAngle).toBe(90);
    expect(n.logoId).toBe('');
    expect(n.logoPos).toBe('mc');
    expect(n.logoSize).toBe(90);
    expect(n.logoOpacity).toBe(3);
    const ok = normalizePaperLayout({ logoId: '0f8fad5b-d9cb-469f-a165-70867728950e', logoPos: 'br' }, d);
    expect(ok).toMatchObject({ logoId: '0f8fad5b-d9cb-469f-a165-70867728950e', logoPos: 'br' });
  });

  it('định dạng từng chỗ trên tờ đề: chỉ giữ giá trị hợp lệ, CSS đúng cho in/Word', () => {
    const d = defaultPaperLayout({ school: 'A' });
    expect(d.styles).toEqual({});
    const n = normalizePaperLayout(
      {
        styles: {
          'Q:a:note': { color: '#C00000', bg: '#fff2cc', border: 'dashed', borderColor: '#1a37a8', font: 'kaiti', size: 99, bold: true, align: 'center' },
          'L:school': { color: 'red; background:url(x)', font: 'Comic', border: 'wavy', bold: 'yes' },
          'X:hack': { color: '#000000' },
        },
      },
      d,
    );
    expect(n.styles['Q:a:note']).toEqual({ color: '#c00000', bg: '#fff2cc', border: 'dashed', borderColor: '#1a37a8', font: 'kaiti', size: 40, bold: true, align: 'center' });
    expect(n.styles['L:school']).toBeUndefined();
    expect(n.styles['X:hack']).toBeUndefined();
    const css = editStyleCss(n.styles['Q:a:note']);
    expect(css).toMatchObject({ color: '#c00000', backgroundColor: '#fff2cc', border: '1px dashed #1a37a8', fontSize: '40pt', fontWeight: 'bold', textAlign: 'center' });
    expect(css.fontFamily).toContain('KaiTi');
    // chỉ đổi màu viền → giữ kiểu viền sẵn có
    expect(editStyleCss({ borderColor: '#2e7d32' })).toEqual({ borderColor: '#2e7d32' });
    expect(validatePaperLayout({ styles: [] })).toHaveLength(1);
    expect(validatePaperLayout({ styles: { 'Q:a:note': { color: '#000000' } } })).toEqual([]);
  });
});

describe('tự chia điểm cho đủ thang', () => {
  const mk = (type: string, n: number, points = 1) => Array.from({ length: n }, (_, i) => ({ id: `${type}${i}`, type, prompt: 'p', points }) as unknown as AssessmentQuestion);
  const sum = (o: Record<string, number>) => Math.round(Object.values(o).reduce((t, x) => t + x, 0) * 100) / 100;

  it('tự luận 3đ, trắc nghiệm còn lại tự tính: 28 câu × 0,25 = 7đ', () => {
    const qs = [...mk('SINGLE_CHOICE', 28), ...mk('ESSAY', 2)];
    const r = planPoints(qs, 10, { ESSAY: { mode: 'total', value: 3 } });
    expect(r.error).toBeNull();
    expect(sum(r.points)).toBe(10);
    expect(r.parts.find((p) => p.key === 'CHOICE')).toMatchObject({ total: 7, min: 0.25, max: 0.25 });
    expect(r.parts.find((p) => p.key === 'ESSAY')).toMatchObject({ total: 3, min: 1.5, max: 1.5 });
  });

  it('trắc nghiệm mỗi câu 1đ, tự luận tự tính phần còn lại', () => {
    const qs = [...mk('SINGLE_CHOICE', 4), ...mk('ESSAY', 3)];
    const r = planPoints(qs, 10, { CHOICE: { mode: 'each', value: 1 } });
    expect(r.error).toBeNull();
    expect(r.parts.find((p) => p.key === 'ESSAY')?.total).toBe(6);
    expect(sum(r.points)).toBe(10);
  });

  it('không chia hết vẫn đủ thang, mỗi câu là bội 0,25', () => {
    const qs = [...mk('SINGLE_CHOICE', 12), ...mk('TRUE_FALSE', 2), ...mk('ESSAY', 2)];
    const r = planPoints(qs, 10, { ESSAY: { mode: 'total', value: 3 } });
    expect(sum(r.points)).toBe(10);
    for (const p of Object.values(r.points)) expect((p * 4) % 1).toBe(0);
    // Đúng–Sai nặng hơn trắc nghiệm một lựa chọn
    expect(r.points.TRUE_FALSE0).toBeGreaterThan(r.points.SINGLE_CHOICE0);
    expect(splitPoints([1, 1, 1], 10)).toEqual([3.25, 3.25, 3.5]);
  });

  it('báo lỗi khi vượt thang hoặc thiếu điểm', () => {
    const qs = [...mk('SINGLE_CHOICE', 10), ...mk('ESSAY', 2)];
    expect(planPoints(qs, 10, { CHOICE: { mode: 'each', value: 1 }, ESSAY: { mode: 'auto' } }).error).toMatch(/không còn điểm/);
    expect(planPoints(qs, 10, { CHOICE: { mode: 'each', value: 0.5 }, ESSAY: { mode: 'each', value: 2 } }).warning).toMatch(/thiếu 1/);
    expect(planPoints(qs, 10, { CHOICE: { mode: 'each', value: 1 }, ESSAY: { mode: 'each', value: 2 } }).error).toMatch(/vượt/);
  });
});

describe('xuat file Word (MHTML)', () => {
  const dec = (doc: string, loc: string) => {
    const part = doc.split('------=_NextPart_TeacherOS_Exam').find((p) => p.includes(`Content-Location: ${loc}`));
    return part ? Buffer.from(part.split('\r\n\r\n')[1].replace(/\s+/g, ''), 'base64') : null;
  };

  it('base64 khop voi Buffer', () => {
    for (const n of [0, 1, 2, 3, 57, 58, 200]) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37) % 256);
      expect(toBase64(bytes).replace(/\r\n/g, '')).toBe(Buffer.from(bytes).toString('base64'));
    }
  });

  it('nhung anh, giu tieng Viet, chi co dau trang khi co anh phu', () => {
    const src = 'http://localhost:3000/api/v1/files/images/abc';
    const png = Uint8Array.from([137, 80, 78, 71, 1, 2, 3]);
    const doc = buildWordMht({ title: 'De <1>', bodyHtml: `<p>C\u00e2u 1</p><img src="${src}">`, images: [{ src, mime: 'image/png', bytes: png }], overlay: { bytes: png } });
    expect(/^[\x00-\x7f]*$/.test(doc)).toBe(true);
    const main = dec(doc, 'file:///C:/TeacherOS/de-kiem-tra.htm')!.toString('utf8');
    expect(main).toContain('C\u00e2u 1');
    expect(main).not.toContain(src);
    expect(main).toContain('de-kiem-tra_files/image001.png');
    expect(main).toContain('De &lt;1&gt;');
    expect(main).toContain('mso-header:url(');
    expect([...dec(doc, 'file:///C:/TeacherOS/de-kiem-tra_files/image001.png')!]).toEqual([...png]);
    expect(dec(doc, 'file:///C:/TeacherOS/de-kiem-tra_files/header.htm')!.toString('utf8')).toContain('chu-chim.png');

    const plain = buildWordMht({ title: 'x', bodyHtml: '<p>a</p>', images: [] });
    expect(plain).not.toContain('header.htm');
  });
});

describe('khung chu thich khi soan de bang AI', () => {
  const qs: AssessmentQuestion[] = [1, 2].map((i) => ({ id: `q${i}`, type: 'SINGLE_CHOICE', prompt: '[Soạn nội dung câu hỏi]', options: ['a', 'b', 'c', 'd'], answer: 0, points: 1 }) as AssessmentQuestion);

  it('prompt chi yeu cau khung chu thich khi duoc chon', () => {
    expect(examAiPrompt(qs)).not.toContain('[Chú thích]');
    const sec = examAiPrompt(qs, { notes: 'section' });
    expect(sec).toContain('BẮT BUỘC ở MỖI phần');
    expect(sec.match(/^\[Chú thích\]$/gm)?.length).toBe(1);
    const per = examAiPrompt(qs, { notes: 'question' });
    expect(per).toContain('BẮT BUỘC trước MỖI câu');
    expect(per).not.toContain('${qMark}');
    expect(per.match(/^\[Chú thích\]$/gm)?.length).toBeGreaterThanOrEqual(2);
  });

  it('dan ket qua AI: [Chu thich] thanh khung cua cau ke tiep', () => {
    const text = [
      '[Phần] I. Trắc nghiệm',
      '[Chú thích]',
      'Công thức: Chủ ngữ + Động từ + Tân ngữ',
      'Ví dụ:',
      '1. 我学习汉语。',
      'Câu 1. 我___汉语。',
      'A. 学习',
      'B. 是',
      'Đáp án: A',
      '[Ghi chú] Gợi ý: 是 nối hai danh từ.',
      'Câu 2. 他___老师。',
      'A. 学习',
      'B. 是',
      'Đáp án: B',
      'Câu 3. Không có khung',
      'A. x',
      'B. y',
      'Đáp án: A',
    ].join('\n');
    const r = parseAssessment(textToParagraphs(text));
    expect(r.questions).toHaveLength(3);
    expect(r.questions[0].note).toBe('Công thức: Chủ ngữ + Động từ + Tân ngữ\nVí dụ:\n1. 我学习汉语。');
    expect(r.questions[0].prompt).toBe('我___汉语。');
    expect(r.questions[1].note).toBe('Gợi ý: 是 nối hai danh từ.');
    expect(r.questions[2].note).toBeUndefined();
    expect(r.headings?.[0]).toBe('I. Trắc nghiệm');
  });

  it('20 cau tra loi ngan chia 4 dang: khung du cau co khung chu thich o cau 1, 6, 11, 16', () => {
    const qs = buildExamQuestions([0, 1, 2, 3].map((i) => ({ section: `Dạng ${i + 1}`, type: 'SHORT_ANSWER' as const, count: 5, points: 1 })));
    for (const lang of ['vi', 'zh'] as const) {
      const r = parseAssessment(textToParagraphs(addNoteSamples(skeletonText(qs, { lang }), 'section', lang)));
      expect(r.questions).toHaveLength(20);
      expect(r.questions.every((q) => q.type === 'SHORT_ANSWER')).toBe(true);
      expect(r.questions.map((q, i) => (q.note ? i + 1 : 0)).filter(Boolean)).toEqual([1, 6, 11, 16]);
      expect([...new Set(r.headings)]).toEqual(['Dạng 1', 'Dạng 2', 'Dạng 3', 'Dạng 4']);
    }
    // Cả hai: khung ngữ pháp mỗi phần + khung từ vựng mỗi câu → câu đầu phần có hai khung riêng
    const both = { section: true, question: true, sectionWhat: 'cấu trúc ngữ pháp', questionWhat: 'từ vựng mới' };
    const r2 = parseAssessment(textToParagraphs(addNoteSamples(skeletonText(qs, { lang: 'zh' }), both, 'zh')));
    expect(r2.questions).toHaveLength(20);
    expect(r2.questions.map((q) => noteBoxes(q.note).length)).toEqual(Array.from({ length: 20 }, (_, i) => (i % 5 === 0 ? 2 : 1)));
    expect(noteBoxes(r2.questions[0].note)[0]).toContain('cấu trúc ngữ pháp');
    expect(noteBoxes(r2.questions[0].note)[1]).toContain('từ vựng mới');
    const pb = examAiPrompt(qs, { notes: both });
    expect(pb).toContain('HAI khung');
    expect(pb).toContain('cấu trúc ngữ pháp');
    expect(pb).toContain('từ vựng mới');
    expect(noteBoxes('a\n---\nb\n\n---  \nc')).toEqual(['a', 'b', 'c']);
    const p = examAiPrompt(qs, { notes: 'section', nameSections: true });
    expect(p).toContain('tự đặt tên');
    expect(p).toContain('Câu 16–20');
  });
});

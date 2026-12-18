import {
  buildExamQuestions,
  defaultPaperLayout,
  examGroups,
  examVersion,
  findExamTemplate,
  legacyCodes,
  makeCodes,
  materializeCode,
  normalizePaperLayout,
  parseAssessmentText,
  printVersions,
  validatePaperLayout,
  validateQuestions,
  type AssessmentQuestion,
  type ExamCode,
} from '@teacheros/shared';

const choice = (id: string, answer: number, options = ['w', 'x', 'y', 'z']): AssessmentQuestion => ({ id, type: 'SINGLE_CHOICE', prompt: `Câu ${id}`, options: options.map((o) => `${o}-${id}`), answer, points: 0.25 });
const essay = (id: string): AssessmentQuestion => ({ id, type: 'ESSAY', prompt: `Tự luận ${id}`, points: 2 });
const base: AssessmentQuestion[] = [...Array.from({ length: 12 }, (_, i) => choice(`c${i}`, i % 4)), essay('e1'), essay('e2')];
const correct = (q: AssessmentQuestion) => (q.type === 'SINGLE_CHOICE' ? q.options[q.answer] : null);

describe('Mã đề lưu lại', () => {
  it('tạo nhiều mã: trộn câu trong từng phần, trộn phương án, đáp án đúng vẫn là phương án đúng', () => {
    const codes = makeCodes(base, 6, 101, { seed: 's', keepFirst: true });
    expect(codes.map((c) => c.code)).toEqual([101, 102, 103, 104, 105, 106]);
    expect(materializeCode(base, codes[0])).toEqual(base);
    const orders = new Set(codes.map((c) => c.order.join()));
    expect(orders.size).toBe(6);
    for (const c of codes) {
      const m = materializeCode(base, c);
      expect(m.map((q) => q.id).sort()).toEqual(base.map((q) => q.id).sort());
      // Phần trắc nghiệm vẫn đứng trước phần tự luận
      expect(examGroups(m).map((g) => g.kind)).toEqual(examGroups(base).map((g) => g.kind));
      for (const q of m) {
        const o = base.find((x) => x.id === q.id)!;
        expect(correct(q)).toBe(correct(o));
      }
    }
  });

  it('de lon 600 cau: luu duoc, tao ma de duoc, bo cuc co ma de hop le, dan van ban nhan du cau', () => {
    const big = Array.from({ length: 600 }, (_, i) => choice(`b${i}`, i % 4));
    expect(validateQuestions(big)).toEqual([]);
    const codes = makeCodes(big, 4, 101, { seed: 'big' });
    expect(codes.every((c) => c.order.length === 600)).toBe(true);
    expect(validatePaperLayout({ ...defaultPaperLayout({ school: 'A' }), codes })).toEqual([]);
    const text = Array.from({ length: 600 }, (_, i) => `Câu ${i + 1}. Hỏi ${i + 1}\nA. a\nB. b\nĐáp án: B`).join('\n');
    expect(parseAssessmentText(text).questions).toHaveLength(600);
    expect(validateQuestions(Array.from({ length: 1001 }, (_, i) => choice(`x${i}`, 0)))).toContain('Tối đa 1000 câu hỏi');
  });

  it('giữ đúng các mã đang in tự động trước đây', () => {
    const layout = { versions: 3, firstCode: 201 };
    const codes = legacyCodes(base, layout, 'asg-1');
    codes.forEach((c, i) => expect(materializeCode(base, c)).toEqual(examVersion(base, i, 'asg-1')));
  });

  it('sửa đề gốc sau khi tạo mã: câu mới chèn sau câu đứng trước nó, câu xoá bị bỏ, phương án đổi số lượng thì không trộn', () => {
    const [c] = makeCodes(base, 1, 101, { seed: 'k' });
    const next = [...base.slice(0, 3), choice('new', 1), ...base.slice(3).filter((q) => q.id !== 'c5')];
    next[0] = { ...(next[0] as Extract<AssessmentQuestion, { type: 'SINGLE_CHOICE' }>), options: ['a', 'b'], answer: 1 };
    const m = materializeCode(next, c);
    expect(m).toHaveLength(next.length);
    expect(m.some((q) => q.id === 'c5')).toBe(false);
    expect(m.findIndex((q) => q.id === 'new')).toBe(m.findIndex((q) => q.id === 'c2') + 1);
    expect(m.find((q) => q.id === 'c0')).toEqual(next[0]);
  });

  it('câu thay riêng: chỉ mã đó đổi, giữ điểm của câu gốc', () => {
    const code: ExamCode = { code: 102, order: base.map((q) => q.id), replace: { c1: { ...choice('c1', 2), prompt: 'Số liệu khác', points: 9 } } };
    const m = materializeCode(base, code);
    expect(m[1].prompt).toBe('Số liệu khác');
    expect(m[1].points).toBe(0.25);
    expect(m[0]).toEqual(base[0]);
  });

  it('đề theo mẫu có bài đọc: mã đề giữ thứ tự câu, chỉ trộn phương án được phép trộn', () => {
    const t = findExamTemplate('thpt-anh')!;
    const qs = buildExamQuestions(t.blocks, { restart: t.layout?.restartNumbering });
    const codes = makeCodes(qs, 3, 101, { seed: 'z' });
    for (const c of codes) expect(materializeCode(qs, c).map((q) => q.id)).toEqual(qs.map((q) => q.id));
  });

  it('đề THPT theo mẫu: trộn câu trong từng phần, lời dẫn phần vẫn in trước câu đầu phần', () => {
    const t = findExamTemplate('thpt-toan')!;
    const qs = buildExamQuestions(t.blocks, { restart: true }).map((q, i) => ({ ...q, prompt: `P${i}` }) as AssessmentQuestion);
    const codes = makeCodes(qs, 4, 101, { seed: 'm' });
    const m = materializeCode(qs, codes[1]);
    expect(m.map((q) => q.id)).not.toEqual(qs.map((q) => q.id));
    // Không câu nào đổi phần
    m.forEach((q, i) => expect(q.section).toBe(qs[i].section));
    // Mỗi phần: đúng một lời dẫn, ở câu đầu phần
    const starts = qs.map((q, i) => i === 0 || q.section !== qs[i - 1].section);
    m.forEach((q, i) => expect(!!q.intro).toBe(starts[i] && !!qs[i].intro));
  });

  it('lưu bố cục: mã đề được làm sạch, chọn mã để in', () => {
    const d = defaultPaperLayout({ school: 'A' });
    const codes = makeCodes(base, 3, 101, { seed: 'p' });
    const raw = { ...d, codes: [...codes, { code: 101, order: [] }, { code: 'x' }], printCodes: [102, 999] };
    const n = normalizePaperLayout(raw, d);
    expect(n.codes.map((c) => c.code)).toEqual([101, 102, 103]);
    expect(n.printCodes).toEqual([102]);
    expect(printVersions(base, n, 'seed').map((v) => v.code)).toEqual([102]);
    expect(printVersions(base, { ...n, printCodes: [] }, 'seed').map((v) => v.code)).toEqual([101, 102, 103]);
    expect(validatePaperLayout({ ...d, codes, printCodes: [101, 103] })).toEqual([]);
    expect(validatePaperLayout({ ...d, codes: [...codes, codes[0]] })[0]).toContain('trùng');
    expect(validatePaperLayout({ ...d, codes: [{ code: 1, order: [], replace: { a: { id: 'a', type: 'SINGLE_CHOICE', prompt: '', options: [], answer: 0, points: 1 } } }] }).length).toBeGreaterThan(0);
  });

  it('không có mã đã lưu → in trộn tự động như trước', () => {
    const d = { ...defaultPaperLayout({ school: 'A' }), versions: 2 };
    const v = printVersions(base, d, 'asg');
    expect(v.map((x) => x.code)).toEqual([d.firstCode, d.firstCode + 1]);
    expect(v[1].questions).toEqual(examVersion(base, 1, 'asg'));
  });
});

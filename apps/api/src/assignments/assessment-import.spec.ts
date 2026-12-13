import { ASSESSMENT_IMPORT_EXAMPLES, parseAssessment, parseAssessmentText, validateQuestions, type AssessmentQuestion } from '@teacheros/shared';

const one = <T extends AssessmentQuestion['type']>(text: string, type: T) => {
  const r = parseAssessmentText(text);
  expect(r.questions).toHaveLength(1);
  expect(r.questions[0].type).toBe(type);
  return r.questions[0] as Extract<AssessmentQuestion, { type: T }>;
};

describe('Nhập câu hỏi bài kiểm tra (đủ 6 dạng)', () => {
  it('mỗi ví dụ trong nút "Xem ví dụ" nhận ra đúng dạng và hợp lệ để lưu', () => {
    for (const ex of ASSESSMENT_IMPORT_EXAMPLES) {
      const r = parseAssessmentText(ex.text);
      expect(r.questions.map((q) => q.type)).toEqual([ex.type]);
      expect(r.warnings).toEqual([]);
      expect(validateQuestions(r.questions)).toEqual([]);
    }
    // Dán tất cả ví dụ một lần → 6 câu theo đúng thứ tự
    const all = parseAssessmentText(ASSESSMENT_IMPORT_EXAMPLES.map((e) => e.text).join('\n\n'));
    expect(all.questions.map((q) => q.type)).toEqual(ASSESSMENT_IMPORT_EXAMPLES.map((e) => e.type));
  });

  it('đề thầy dán (có dấu ` quanh công thức Excel) → 2 câu một đáp án', () => {
    const r = parseAssessmentText(
      [
        'Câu 22. Một máy tính cá nhân bỗng chạy chậm hơn bình thường, xuất hiện nhiều cửa sổ quảng cáo lạ. Nguyên nhân nào phù hợp nhất?',
        'A. Máy tính có thể đã bị lây nhiễm phần mềm độc hại (malware/virus) từ tệp tải về không đáng tin cậy',
        'B. Độ phân giải màn hình bị chỉnh sai',
        'C. Pin bàn phím không dây sắp hết năng lượng',
        'D. Cáp mạng LAN bị cắm nhầm cổng trên bộ định tuyến',
        'Đáp án: A',
        '',
        'Câu 23. Trong Excel, xét công thức `=IF(D5>=8, "Giỏi", "Khá")`. Nếu ô D5 chứa giá trị là `7.5`, công thức trên sẽ trả về kết quả nào?',
        'A. `Khá`',
        'B. `Giỏi`',
        'C. `TRUE`',
        'D. `#VALUE!`',
        'Đáp án: A',
      ].join('\n'),
    );
    expect(r.questions.map((q) => q.type)).toEqual(['SINGLE_CHOICE', 'SINGLE_CHOICE']);
    const q2 = r.questions[1] as Extract<AssessmentQuestion, { type: 'SINGLE_CHOICE' }>;
    expect(q2.prompt).toContain('=IF(D5>=8, "Giỏi", "Khá")');
    expect(q2.options).toEqual(['Khá', 'Giỏi', 'TRUE', '#VALUE!']);
    expect(q2.answer).toBe(0);
  });

  it('nhiều đáp án, Đúng/Sai dạng gọn, điểm trong ngoặc', () => {
    expect(one('Câu 1. Chọn các số chẵn\nA. 2  B. 3  C. 4  D. 5\nĐáp án: A và C', 'MULTIPLE_CHOICE').answers).toEqual([0, 2]);
    const tf = one('Câu 2 (1,5 điểm). Xét các ý\na) Ý một\nb) Ý hai\nc) Ý ba\nd) Ý bốn\nĐáp án: ĐSSĐ', 'TRUE_FALSE');
    expect(tf.statements.map((s) => s.answer)).toEqual([true, false, false, true]);
    expect(tf.points).toBe(1.5);
    // "d) Sai" — chữ d là nhãn ý, không phải "Đúng"
    const tf2 = one('Câu 3. Xét\na) A\nb) B\nc) C\nd) D\nĐáp án: a) Đúng b) Sai c) Sai d) Sai', 'TRUE_FALSE');
    expect(tf2.statements.map((s) => s.answer)).toEqual([true, false, false, false]);
  });

  it('tiêu đề phần quyết định dạng câu; bảng đáp án cuối đề', () => {
    const r = parseAssessmentText(
      [
        'PHẦN I. TRẮC NGHIỆM',
        'Câu 1. 1 + 1 = ?',
        'A. 1',
        'B. 2',
        'PHẦN II. TRẢ LỜI NGẮN',
        'Câu 2. Hàm nào trả về độ dài xâu?',
        'PHẦN III. TỰ LUẬN',
        'Câu 3 (3 điểm). Trình bày thuật toán tìm kiếm tuần tự.',
        'ĐÁP ÁN',
        '1.B',
        'Câu 2: len',
        'Câu 3: Duyệt lần lượt từng phần tử, so sánh với giá trị cần tìm.',
      ].join('\n'),
    );
    expect(r.questions.map((q) => q.type)).toEqual(['SINGLE_CHOICE', 'SHORT_ANSWER', 'ESSAY']);
    expect((r.questions[0] as Extract<AssessmentQuestion, { type: 'SINGLE_CHOICE' }>).answer).toBe(1);
    expect((r.questions[1] as Extract<AssessmentQuestion, { type: 'SHORT_ANSWER' }>).accepted).toEqual(['len']);
    const es = r.questions[2] as Extract<AssessmentQuestion, { type: 'ESSAY' }>;
    expect(es.points).toBe(3);
    expect(es.guide).toContain('Duyệt lần lượt');
  });

  it('câu không phương án, không đáp án → tự luận; đáp án dài nhiều dòng → tự luận có hướng dẫn chấm', () => {
    expect(one('Câu 1. Em hãy nêu vai trò của hệ điều hành.', 'ESSAY').points).toBe(2);
    const es = one('Câu 2. Viết chương trình tính tổng 1..n.\nĐáp án:\nn = int(input())\nprint(n*(n+1)//2)', 'ESSAY');
    expect(es.guide).toContain('print(n*(n+1)//2)');
  });

  it('điền khuyết một dòng; dấu [ ] trong câu có phương án không bị hiểu nhầm', () => {
    const fb = one('Câu 1. Điền vào chỗ trống: Python dùng hàm [print] để in.', 'FILL_BLANK');
    expect(fb.text).toContain('[print]');
    const sc = one('Câu 2. Cho a = [5, 3, 8]. a[0] bằng?\nA. 5\nB. 3\nĐáp án: A', 'SINGLE_CHOICE');
    expect(sc.answer).toBe(0);
  });

  it('file Word: phương án in đậm là đáp án; dòng "Câu lệnh…" không bị coi là câu mới', () => {
    const p = (text: string, boldFrom = -1) => ({ text, mask: [...text].map((_, i) => boldFrom >= 0 && i >= boldFrom) });
    const r = parseAssessment([p('Câu 1. Câu lệnh nào in ra màn hình?'), p('A. input()'), p('B. print()', 0), p('C. len()')]);
    expect(r.questions).toHaveLength(1);
    expect((r.questions[0] as Extract<AssessmentQuestion, { type: 'SINGLE_CHOICE' }>).answer).toBe(1);
  });
});

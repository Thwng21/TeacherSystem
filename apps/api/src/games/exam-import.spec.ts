import { parseExam, parseExamText } from '@teacheros/shared';

describe('Nhập đề từ file', () => {
  it('đề trắc nghiệm có dòng "Đáp án" sau mỗi câu', () => {
    const r = parseExamText(
      [
        'ĐỀ KIỂM TRA 15 PHÚT – TIN HỌC 6',
        'Câu 1: Đơn vị nhỏ nhất để đo dung lượng thông tin là',
        'A. Byte',
        'B. Bit',
        'C. KB',
        'D. MB',
        'Đáp án: B',
        'Câu 2. Thiết bị nào là thiết bị vào?',
        'A. Màn hình   B. Loa   C. Bàn phím   D. Máy in',
        'Đáp án: C',
        'Giải thích: Bàn phím dùng để nhập dữ liệu.',
      ].join('\n'),
    );
    expect(r.template).toBe('QUIZ');
    expect(r.title).toContain('KIỂM TRA');
    const items = (r.data as { items: { prompt: string; options: string[]; answer: number; explain?: string }[] }).items;
    expect(items).toHaveLength(2);
    expect(items[0].options).toEqual(['Byte', 'Bit', 'KB', 'MB']);
    expect(items[0].answer).toBe(1);
    expect(items[1].options).toEqual(['Màn hình', 'Loa', 'Bàn phím', 'Máy in']);
    expect(items[1].answer).toBe(2);
    expect(items[1].explain).toContain('Bàn phím');
    expect(r.warnings).toEqual([]);
  });

  it('bảng đáp án cuối đề và dấu * đánh dấu đáp án', () => {
    const r = parseExamText(
      ['Câu 1: 1 + 1 = ?', 'A. 1', 'B. 2', 'Câu 2: Thủ đô Việt Nam?', '*A. Hà Nội', 'B. Huế', 'Câu 3: 2 x 3 = ?', 'A. 5', 'B. 6', 'C. 7', 'ĐÁP ÁN', '1.B 3.B'].join('\n'),
    );
    const items = (r.data as { items: { answer: number }[] }).items;
    expect(items.map((i) => i.answer)).toEqual([1, 0, 1]);
  });

  it('đáp án in đậm trong file Word', () => {
    const text = 'B. Bit';
    const r = parseExam([
      { text: 'Câu 1: Đơn vị nhỏ nhất?' },
      { text: 'A. Byte' },
      { text, mask: [...text].map((_, i) => i >= 3) },
      { text: 'C. KB' },
    ]);
    expect((r.data as { items: { answer: number }[] }).items[0].answer).toBe(1);
  });

  it('câu Đúng/Sai nhiều ý (a, b, c, d) theo mẫu đề mới', () => {
    const r = parseExamText(['Câu 1: Về bộ nhớ máy tính:', 'a) RAM mất dữ liệu khi tắt máy.', 'b) ROM ghi được dễ dàng.', 'Đáp án: a-Đ, b-S'].join('\n'));
    expect(r.template).toBe('TRUE_FALSE');
    const items = (r.data as { items: { statement: string; answer: boolean }[] }).items;
    expect(items.map((i) => i.answer)).toEqual([true, false]);
    expect(items[0].statement).toContain('RAM');
  });

  it('cảnh báo khi thiếu đáp án và bỏ qua câu tự luận', () => {
    const r = parseExamText(['Câu 1: Hỏi?', 'A. x', 'B. y', 'Câu 2: Trình bày khái niệm thông tin.'].join('\n'));
    expect(r.stats.questions).toBe(1);
    expect(r.warnings.join(' ')).toContain('Câu 1');
    expect(r.warnings.join(' ')).toContain('Câu 2');
  });
});

import { parseOutline } from './outline';

describe('Đọc mục lục phân phối chương trình', () => {
  it('nhận chủ đề, bài, số tiết, tuần', () => {
    const r = parseOutline(
      [
        'Chủ đề A. Máy tính và cộng đồng',
        'Bài 1. Thông tin và dữ liệu (2 tiết) Tuần 1-2',
        'Bài 2: Xử lí thông tin',
        'Chủ đề B: Mạng máy tính và Internet',
        'Bài 4. Mạng máy tính | 2 | 5',
        '- Ôn tập giữa kì (1 tiết)',
      ].join('\n'),
    );
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ code: 'Chủ đề A', title: 'Máy tính và cộng đồng' });
    expect(r[0].lessons[0]).toEqual({ title: 'Bài 1. Thông tin và dữ liệu', periods: 2, plannedWeek: 1 });
    expect(r[0].lessons[1]).toEqual({ title: 'Bài 2: Xử lí thông tin', periods: 1, plannedWeek: null });
    expect(r[1].lessons[0]).toEqual({ title: 'Bài 4. Mạng máy tính', periods: 2, plannedWeek: 5 });
    expect(r[1].lessons[1].title).toBe('Ôn tập giữa kì');
  });

  it('bài không có chủ đề → gom vào "Nội dung"', () => {
    const r = parseOutline('Bài 1. A\nBài 2. B');
    expect(r[0].title).toBe('Nội dung');
    expect(r[0].lessons).toHaveLength(2);
  });
});

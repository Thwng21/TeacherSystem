import { buildWordMht, clearQuestionStyles, defaultPaperLayout, normalizePaperLayout, QUESTION_FORMAT_STANDARD, validatePaperLayout } from '@teacheros/shared';

const d = defaultPaperLayout({});

describe('định dạng chung cho mọi câu', () => {
  it('đề cũ giữ như trước: căn trái, tự xếp phương án', () => {
    expect(normalizePaperLayout({ school: 'A' }, d)).toMatchObject({ questionAlign: 'left', optionAlign: 'left', lineSpacing: 0, questionGap: 5, optionIndent: 12, optionCols: 0 });
  });

  it('lưu rồi mở lại giữ nguyên; giá trị lạ được kéo về khoảng cho phép', () => {
    const l = { ...d, ...QUESTION_FORMAT_STANDARD, lineSpacing: 1.15, optionCols: 2 };
    expect(validatePaperLayout(l)).toEqual([]);
    expect(normalizePaperLayout(l, d)).toMatchObject({ questionAlign: 'justify', lineSpacing: 1.15, optionCols: 2 });
    expect(normalizePaperLayout({ questionAlign: 'x', lineSpacing: 9, questionGap: -4, optionIndent: 500, optionCols: 3 }, d)).toMatchObject({ questionAlign: 'left', lineSpacing: 2, questionGap: 0, optionIndent: 40, optionCols: 0 });
  });

  it('bỏ căn lề riêng của câu, giữ màu, giữ tiêu đề đề và tên phần', () => {
    expect(
      clearQuestionStyles({ 'Q:a:head': { align: 'right', color: '#ff0000' }, 'Q:b:head': { align: 'center' }, 'L:school': { align: 'left' }, 'S:a': { align: 'center' } }, ['align']),
    ).toEqual({ 'Q:a:head': { color: '#ff0000' }, 'L:school': { align: 'left' }, 'S:a': { align: 'center' } });
  });

  it('Word theo giãn dòng đã chọn, không kéo giãn dòng trước chỗ xuống dòng', () => {
    const html = (lineHeight?: number) => Buffer.from(buildWordMht({ title: 't', bodyHtml: '', images: [], lineHeight }).split('\r\n\r\n')[3].replace(/\s/g, ''), 'base64').toString('utf8');
    expect(html()).toContain('line-height:135%');
    expect(html(1.15)).toContain('line-height:115%');
    expect(html()).toContain('DoNotExpandShiftReturn');
  });
});

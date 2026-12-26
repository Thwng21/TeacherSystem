import { buildWordMht, defaultPaperLayout, normalizePaperLayout, pageBands, pageNumberText, validatePaperLayout, WORD_PAGE, WORD_PAGES } from '@teacheros/shared';

const d = defaultPaperLayout({});
const parts = (mht: string) =>
  mht
    .split('------=_NextPart_TeacherOS_Exam')
    .filter((p) => p.includes('Content-Location'))
    .map((p) => p.split('\r\n\r\n')[1])
    .map((b) => Buffer.from(b.replace(/\s/g, ''), 'base64').toString('utf8'));

describe('số trang, đầu trang, chân trang', () => {
  it('mặc định và bố cục cũ: không in gì thêm', () => {
    expect(pageBands(d, 1, 4)).toBeNull();
    expect(pageBands({}, 1, 4)).toBeNull();
    expect(normalizePaperLayout({ school: 'A' }, d)).toMatchObject({ headerText: '', footerText: '', pageNumber: 'none', pageNumberPos: 'bc' });
  });

  it('các kiểu số trang; đề không có mã thì bỏ phần mã đề', () => {
    expect(pageNumberText('plain', 2, 4)).toBe('2');
    expect(pageNumberText('page', 2, 4)).toBe('Trang 2');
    expect(pageNumberText('total', 2, 4)).toBe('Trang 2/4');
    expect(pageNumberText('code', 2, 4, 101)).toBe('Mã đề 101 – Trang 2/4');
    expect(pageNumberText('code', 2, 4)).toBe('Trang 2/4');
  });

  it('đặt đúng vị trí; số trang trùng chỗ với chữ thì nối sau chữ', () => {
    const l = { headerText: ' Trường A ', headerAlign: 'right', footerText: 'Tin 7', footerAlign: 'center', pageNumber: 'page', pageNumberPos: 'bc' } as const;
    expect(pageBands(l, 3, 4)).toEqual({ header: ['', '', 'Trường A'], footer: ['', 'Tin 7 – Trang 3', ''] });
    expect(pageBands({ ...l, pageNumberPos: 'tl' }, 3, 4)).toEqual({ header: ['Trang 3', '', 'Trường A'], footer: ['', 'Tin 7', ''] });
  });

  it('lưu rồi mở lại giữ nguyên; giá trị lạ về mặc định', () => {
    const l = { ...d, headerText: 'A\n B', headerAlign: 'center' as const, pageNumber: 'code' as const, pageNumberPos: 'tr' as const };
    expect(validatePaperLayout(l)).toEqual([]);
    expect(normalizePaperLayout(l, d)).toMatchObject({ headerText: 'A B', headerAlign: 'center', pageNumber: 'code', pageNumberPos: 'tr' });
    expect(normalizePaperLayout({ pageNumber: 'x', pageNumberPos: 'zz', footerAlign: 'top', footerText: 'a'.repeat(200) }, d)).toMatchObject({ pageNumber: 'none', pageNumberPos: 'bc', footerAlign: 'left', footerText: 'a'.repeat(150) });
  });

  it('Word: mỗi mã đề một section, đánh số lại từ 1, chữ được thoát ký tự', () => {
    const mht = buildWordMht({
      title: 't',
      bodyHtml: '',
      images: [],
      sections: [
        { html: '<p>de 1</p>', header: ['A & B', '', ''], footer: ['', `Trang ${WORD_PAGE}/${WORD_PAGES}`, ''] },
        { html: '<p>de 2</p>', header: ['', '', ''], footer: ['', '', 'x'] },
      ],
    });
    const [main, bands] = parts(mht);
    expect(main.match(/mso-page-numbers:1/g)).toHaveLength(2);
    expect(main).toContain('<div class=Section2><p>de 2</p></div>');
    expect(main).toContain('mso-break-type:section-break');
    expect(bands).toContain('A &amp; B');
    expect(bands).toContain('SECTIONPAGES');
    expect(bands).toContain('id=f2');
  });

  it('Word không có đầu trang, chân trang: giữ một section như cũ', () => {
    const [main, ...rest] = parts(buildWordMht({ title: 't', bodyHtml: '<p>a</p>', images: [] }));
    expect(main).toContain('<div class=Section1><p>a</p></div>');
    expect(main).not.toContain('mso-page-numbers');
    expect(rest).toHaveLength(0);
  });
});

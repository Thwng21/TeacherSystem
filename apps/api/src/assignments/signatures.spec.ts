import { buildWordMht, defaultPaperLayout, MAX_SIGNATURES, normalizePaperLayout, PAPER_CONTENT_MM, validatePaperLayout, withoutSignatures, wordFloatingImage } from '@teacheros/shared';

const fileId = '0f8fad5b-d9cb-469f-a165-70867728950e';
const sig = { id: 'a1', fileId, name: 'Nguyễn Văn An', w: 45, ratio: 0.4, at: 'q:cau-1', x: 20, y: 5 };
const d = defaultPaperLayout({});

describe('chữ ký trên tờ đề', () => {
  it('bố cục cũ chưa có chữ ký vẫn mở được', () => {
    expect(normalizePaperLayout({ school: 'A' }, d).signatures).toEqual([]);
  });

  it('giữ nguyên chữ ký hợp lệ, kéo số đo quá khổ về trong trang', () => {
    expect(normalizePaperLayout({ signatures: [sig] }, d).signatures).toEqual([sig]);
    const [s] = normalizePaperLayout({ signatures: [{ ...sig, w: 900, x: 999, y: -5, at: 'zz', ratio: 'x' }] }, d).signatures;
    expect(s).toMatchObject({ w: 120, x: PAPER_CONTENT_MM - 120, y: 0, at: 'end', ratio: 0.4 });
  });

  it('từ chối ảnh lạ, mã trùng, quá số lượng', () => {
    expect(validatePaperLayout({ signatures: [sig] })).toEqual([]);
    expect(validatePaperLayout({ signatures: [{ ...sig, fileId: '../x' }] })).toHaveLength(1);
    expect(validatePaperLayout({ signatures: [sig, sig] })).toHaveLength(1);
    expect(validatePaperLayout({ signatures: Array.from({ length: MAX_SIGNATURES + 1 }, (_, i) => ({ ...sig, id: `s${i}` })) })).toHaveLength(1);
    expect(validatePaperLayout({ signatures: 'x' })).toHaveLength(1);
  });

  it('đề chép sang giáo viên khác không mang theo chữ ký', () => {
    expect(withoutSignatures({ school: 'A', signatures: [sig] })).toEqual({ school: 'A' });
    expect(withoutSignatures(null)).toBeNull();
  });

  it('nhúng ảnh nổi vào file Word', () => {
    const doc = buildWordMht({ title: 't', bodyHtml: `<p><!--${wordFloatingImage({ n: 1, src: 'chu-ky:a1', x: 10, y: 5, w: 45, h: 18 })}--></p>`, images: [{ src: 'chu-ky:a1', mime: 'image/png', bytes: new Uint8Array([1, 2, 3]) }] });
    const html = Buffer.from(doc.split('\r\n\r\n')[3].replace(/\s/g, ''), 'base64').toString('utf8');
    expect(html).toContain('v:imagedata src="file:///C:/TeacherOS/de-kiem-tra_files/image001.png"');
    expect(html).not.toContain('chu-ky:a1');
  });
});

import JSZip from 'jszip';
import { parseExam } from '@teacheros/shared';
import { readDocxParagraphs } from './docx-reader';

const run = (t: string, bold = false) => `<w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${t}</w:t></w:r>`;
const para = (inner: string, num?: { id: number; lvl: number }) =>
  `<w:p>${num ? `<w:pPr><w:numPr><w:ilvl w:val="${num.lvl}"/><w:numId w:val="${num.id}"/></w:numPr></w:pPr>` : ''}${inner}</w:p>`;

async function makeDocx(body: string) {
  const zip = new JSZip();
  zip.file('word/document.xml', `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${body}</w:body></w:document>`);
  zip.file(
    'word/numbering.xml',
    `<w:numbering xmlns:w="x">
      <w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="Câu %1:"/></w:lvl>
        <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="upperLetter"/><w:lvlText w:val="%2."/></w:lvl></w:abstractNum>
      <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
    </w:numbering>`,
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('Đọc file Word', () => {
  it('tái tạo "Câu 1:", "A." từ đánh số tự động và nhận đáp án in đậm', async () => {
    const buf = await makeDocx(
      [
        para(run('Kiểm tra Tin học &amp; Công nghệ')),
        para(run('Thiết bị ra là'), { id: 1, lvl: 0 }),
        para(run('Bàn phím'), { id: 1, lvl: 1 }),
        para(run('Màn hình', true), { id: 1, lvl: 1 }),
        para(run('Chuột'), { id: 1, lvl: 1 }),
        para(run('RAM là bộ nhớ'), { id: 1, lvl: 0 }),
        para(run('trong', true), { id: 1, lvl: 1 }),
        para(run('ngoài'), { id: 1, lvl: 1 }),
      ].join(''),
    );
    const paras = await readDocxParagraphs(buf);
    expect(paras[0].text).toBe('Kiểm tra Tin học & Công nghệ');
    expect(paras[1].text).toBe('Câu 1: Thiết bị ra là');
    expect(paras[3].text).toBe('B. Màn hình');
    expect(paras[6].text).toBe('A. trong');
    const r = parseExam(paras);
    const items = (r.data as { items: { prompt: string; options: string[]; answer: number }[] }).items;
    expect(items).toHaveLength(2);
    expect(items[0].options).toEqual(['Bàn phím', 'Màn hình', 'Chuột']);
    expect(items.map((i) => i.answer)).toEqual([1, 0]);
    expect(r.warnings).toEqual([]);
  });

  it('báo lỗi rõ ràng khi không phải file Word', async () => {
    await expect(readDocxParagraphs(Buffer.from('không phải zip'))).rejects.toThrow('.docx');
  });
});

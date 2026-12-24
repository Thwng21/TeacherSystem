import * as ExcelJS from 'exceljs';
import { buildNameTemplate, parseNameList } from './name-list';
import { buildSheets } from './office-records';

const book = async (fill: (ws: ExcelJS.Worksheet, wb: ExcelJS.Workbook) => void) => {
  const wb = new ExcelJS.Workbook();
  fill(wb.addWorksheet('8A1'), wb);
  return Buffer.from(await wb.xlsx.writeBuffer());
};
const ok = async (b: Buffer) => {
  const r = await parseNameList(b);
  if ('error' in r) throw new Error(r.error);
  return r;
};

describe('Đọc danh sách tên từ Excel', () => {
  it('xuất Excel nhiều phòng: tên trang trùng hoặc có ký tự cấm vẫn mở được', async () => {
    const s = (name: string) => ({ name, title: 'x', head: ['STT', 'Tên'], rows: [[1, 'An'], [2, { a: 1 }]] });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await buildSheets([s('Phòng 1/2'), s('Phòng 1:2'), s('p'.repeat(60))])) as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Phòng 1-2', 'Phòng 1-2 2', 'p'.repeat(27)]);
    expect(wb.worksheets[0].getCell('B4').value).toBe('An');
    expect(wb.worksheets[0].getCell('B5').value).toBe('');
  });

  it('đọc được chính file mẫu', async () => {
    const { people } = await ok(await buildNameTemplate());
    expect(people).toHaveLength(2);
    expect(people[0]).toMatchObject({ fullName: 'Nguyễn Văn An', className: '8A1', dateOfBirth: '2013-03-21', gender: 'MALE', address: '12 Trần Phú', guardian: { relation: 'Bố', name: 'Nguyễn Văn Bình' } });
  });

  it('tiêu đề nằm dưới tên trường, họ đệm và tên ở hai cột, bỏ dòng tổng cộng', async () => {
    const { people } = await ok(
      await book((ws) => {
        ws.addRow(['TRƯỜNG THCS MẪU']);
        ws.addRow([]);
        ws.addRow(['STT', 'Họ và tên đệm', 'Tên', 'Lớp']);
        ws.addRow([1, 'Trần Quốc', 'Cường', '9B']);
        ws.addRow([2, 'Đỗ Minh', 'Đức', '9B']);
        ws.addRow(['', 'Tổng cộng: 2 học sinh']);
      }),
    );
    expect(people.map((p) => [p.fullName, p.className])).toEqual([['Trần Quốc Cường', '9B'], ['Đỗ Minh Đức', '9B']]);
  });

  it('ô "Họ và tên" trộn hai cột', async () => {
    const { people } = await ok(
      await book((ws) => {
        ws.addRow(['STT', 'Họ và tên', '', 'Ngày sinh']);
        ws.mergeCells('B1:C1');
        ws.addRow([1, 'Lê Thị', 'Hoa', '31/02/2013']);
      }),
    );
    expect(people[0]).toMatchObject({ fullName: 'Lê Thị Hoa', dateOfBirth: null });
  });

  it('chỉ có một cột tên, không tiêu đề; nhiều trang tính', async () => {
    const r = await ok(
      await book((ws, wb) => {
        ws.addRow([1, 'Lê Thị Hoa']);
        ws.addRow([2, 'Phạm Minh']);
        wb.addWorksheet('8A2').addRows([['Họ tên'], ['Đỗ An']]);
      }),
    );
    expect(r.people.map((p) => p.fullName)).toEqual(['Lê Thị Hoa', 'Phạm Minh', 'Đỗ An']);
    expect(r.notes).toHaveLength(1);
  });

  it('file hỏng hoặc không có tên thì báo lỗi', async () => {
    expect(await parseNameList(Buffer.from('abc'))).toHaveProperty('error');
    expect(await parseNameList(await book((ws) => ws.addRow([1, 2, 3])))).toHaveProperty('error');
  });
});

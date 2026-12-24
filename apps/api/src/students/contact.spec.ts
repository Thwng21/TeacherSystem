import * as ExcelJS from 'exceljs';
import { buildRosterExport, buildRosterTemplate, parseRosterWorkbook } from '../classes/roster-excel';
import { cleanPhone, contactColumn, readGuardians } from './contact';

const NOW = new Date('2026-12-12T00:00:00Z');
async function book(rows: (string | number | null)[][]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('S');
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe('liên hệ học sinh', () => {
  it('chuẩn hoá số điện thoại', () => {
    for (const s of ['0912 345 678', '0912.345.678', '+84912345678', '84912345678', '912345678', '+84 0912345678']) expect(cleanPhone(s)).toBe('0912345678');
    expect(cleanPhone('024 3825 1234')).toBe('02438251234');
    expect(cleanPhone('  ')).toBe('');
    for (const s of ['12345', 'abc', '0912345678901', '0912345678 / 0987654321']) expect(cleanPhone(s)).toBeNull();
  });

  it('nhận ra cột, không nhầm tên phụ huynh với tên học sinh', () => {
    expect(contactColumn('Họ và tên')).toBeNull();
    expect(contactColumn('Tên học sinh')).toBeNull();
    expect(contactColumn('Mã học sinh')).toBeNull();
    expect(contactColumn('Họ tên phụ huynh')).toBe('gName');
    expect(contactColumn('Phụ huynh')).toBe('gName');
    expect(contactColumn('SĐT phụ huynh')).toBe('gPhone');
    expect(contactColumn('SĐT')).toBe('gPhone');
    expect(contactColumn('Điện thoại học sinh')).toBe('phone');
    expect(contactColumn('Họ tên bố')).toBe('fName');
    expect(contactColumn('SĐT mẹ')).toBe('mPhone');
    expect(contactColumn('SĐT bố/mẹ')).toBe('gPhone');
    expect(contactColumn('Nghề nghiệp bố')).toBe('skip');
    expect(contactColumn('Quan hệ')).toBe('gRelation');
    expect(contactColumn('Địa chỉ')).toBe('address');
  });

  it('đọc file có cột phụ huynh đứng trước cột tên học sinh', async () => {
    const r = await parseRosterWorkbook(
      await book([
        ['STT', 'Họ tên bố', 'Họ và tên', 'SĐT bố', 'Họ tên mẹ', 'SĐT mẹ', 'Địa chỉ'],
        [1, 'Nguyễn Văn Ba', 'Nguyễn Văn An', 912345678, 'Lê Thị Tư', '', '12 Lê Lợi'],
        [2, '', 'Trần Thị Bình', '', '', '', ''],
        [3, '', 'Lê Văn Cường', '123', '', '', ''],
      ]),
      NOW,
    );
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0].fullName).toBe('Nguyễn Văn An');
    expect(r.rows[0].contact).toEqual({
      address: '12 Lê Lợi',
      guardians: [
        { relation: 'Bố', name: 'Nguyễn Văn Ba', phone: '0912345678' },
        { relation: 'Mẹ', name: 'Lê Thị Tư', phone: '' },
      ],
    });
    expect(r.rows[1].contact).toBeNull();
    expect(r.errors).toEqual([{ row: 4, message: expect.stringContaining('của bố') }]);
  });

  it('điền vào file mẫu rồi nhập lại được', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await buildRosterTemplate('6A1')) as unknown as ArrayBuffer);
    wb.worksheets[0].addRow([1, '6101', 'Nguyễn Văn An', '', '', 'Nam', 'Nguyễn Văn Ba', 'Bố', '0912345678', '0987654321', '12 Lê Lợi']);
    const r = await parseRosterWorkbook(Buffer.from(await wb.xlsx.writeBuffer()), NOW);
    expect(r.errors).toEqual([]);
    expect(r.rows[0].contact).toEqual({ phone: '0987654321', address: '12 Lê Lợi', guardians: [{ relation: 'Bố', name: 'Nguyễn Văn Ba', phone: '0912345678' }] });
  });

  it('xuất danh sách kèm phụ huynh', async () => {
    const buf = await buildRosterExport('Lớp', [
      { studentNumber: 1, studentCode: 'A1', fullName: 'An', dateOfBirth: null, gender: null, accountStatus: 'ACTIVE', lastLoginAt: null, guardians: [{ relation: 'Bố', name: 'Ba', phone: '0912345678' }, { relation: 'Mẹ', name: 'Tư', phone: '' }] },
    ]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    expect(wb.worksheets[0].getCell('H4').value).toBe('Ba (Bố); Tư (Mẹ)');
    expect(wb.worksheets[0].getCell('I4').value).toBe('0912345678');
  });

  it('bỏ dữ liệu lạ khi đọc từ DB', () => {
    expect(readGuardians([{ name: 'A' }, null, 'x', { phone: 1 }] as never)).toEqual([{ relation: '', name: 'A', phone: '' }]);
    expect(readGuardians(null)).toEqual([]);
  });
});

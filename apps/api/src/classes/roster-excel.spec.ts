import * as ExcelJS from 'exceljs';
import { buildRosterExport, buildRosterTemplate, parseBirthDate, parseGender, parseRosterWorkbook } from './roster-excel';

const NOW = new Date('2026-12-12T00:00:00Z');

async function workbook(rows: (string | Date | null)[][], titleRows = 0): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('S');
  for (let i = 0; i < titleRows; i++) ws.addRow([`Tiêu đề ${i}`]);
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe('roster excel', () => {
  it('parses dates in Vietnamese formats and rejects impossible ones', () => {
    expect((parseBirthDate('21/03/2014', NOW) as Date).toISOString()).toBe('2014-03-21T00:00:00.000Z');
    expect((parseBirthDate('2014-03-21', NOW) as Date).toISOString()).toBe('2014-03-21T00:00:00.000Z');
    expect(parseBirthDate('31/02/2014', NOW)).toBe('invalid');
    expect(parseBirthDate('01/01/1950', NOW)).toBe('invalid');
    expect(parseBirthDate('', NOW)).toBeNull();
    expect((parseBirthDate(new Date(Date.UTC(2013, 0, 5)), NOW) as Date).toISOString()).toBe('2013-01-05T00:00:00.000Z');
  });

  it('parses gender labels', () => {
    expect(parseGender('Nam')).toBe('MALE');
    expect(parseGender('nữ')).toBe('FEMALE');
    expect(parseGender('Nu')).toBe('FEMALE');
    expect(parseGender('')).toBeNull();
    expect(parseGender('x')).toBe('invalid');
  });

  it('parses a roster, locating the header below title rows', async () => {
    const buf = await workbook(
      [
        ['STT', 'Họ và tên (*)', 'Ngày sinh (dd/mm/yyyy)', 'Giới tính', 'Mã học sinh'],
        ['1', '  Nguyễn  Văn An ', '21/03/2014', 'Nam', ''],
        ['2', 'Trần Thị Bình', '', 'Nữ', 'thcs250012'],
        [null, null, null, null, null],
        ['3', 'Lê @', '30/02/2014', 'abc', 'THCS250012'],
      ],
      2,
    );
    const result = await parseRosterWorkbook(buf, NOW);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({ fullName: 'Nguyễn Văn An', gender: 'MALE', studentCode: null });
    expect(result.rows[1]).toMatchObject({ fullName: 'Trần Thị Bình', studentCode: 'THCS250012', dateOfBirth: null });
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].row).toBe(7);
    expect(result.errors[0].message).toContain('Họ tên');
    expect(result.errors[0].message).toContain('Ngày sinh');
    expect(result.errors[0].message).toContain('trùng');
  });

  it('reads a teacher sheet with "Tên học sinh" and "Mật khẩu" columns (numeric passwords)', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('S');
    ws.addRow(['STT', 'MHS', 'Tên học sinh', 'Mật khẩu']);
    ws.addRow([1, '6101', 'Phạm Hữu Thân Thương', '6101']);
    ws.addRow([2, 6102, 'Học sinh 02', 6102]);
    ws.addRow([3, '', 'Học sinh 03', '']);
    ws.addRow([4, '6104', 'Học sinh 04', 'a b']);
    const result = await parseRosterWorkbook(Buffer.from(await wb.xlsx.writeBuffer()), NOW);
    expect(result.rows).toHaveLength(3);
    expect(result.rows[0]).toMatchObject({ fullName: 'Phạm Hữu Thân Thương', studentCode: '6101', password: '6101' });
    expect(result.rows[1]).toMatchObject({ fullName: 'Học sinh 02', studentCode: '6102', password: '6102' });
    expect(result.rows[2]).toMatchObject({ studentCode: null, password: null });
    expect(result.errors).toEqual([{ row: 5, message: expect.stringContaining('Mật khẩu') }]);
  });

  it('reports a missing name column', async () => {
    const buf = await workbook([['A', 'B'], ['1', '2']]);
    const result = await parseRosterWorkbook(buf, NOW);
    expect(result.rows).toHaveLength(0);
    expect(result.errors[0].message).toContain('Họ và tên');
  });

  it('rejects non-xlsx content', async () => {
    const result = await parseRosterWorkbook(Buffer.from('not excel'), NOW);
    expect(result.errors[0].message).toContain('.xlsx');
  });

  it('round-trips the generated template', async () => {
    const template = await buildRosterTemplate('6A1');
    const result = await parseRosterWorkbook(template, NOW);
    // Mẫu trống → không có dữ liệu, nhưng nhận ra cột tiêu đề
    expect(result.errors).toEqual([{ row: 0, message: 'File không có dòng dữ liệu học sinh nào' }]);
  });

  it('builds an export workbook', async () => {
    const buf = await buildRosterExport('Lớp 6A1', [
      { studentNumber: 1, studentCode: 'THCS260001', fullName: 'Nguyễn Văn An', dateOfBirth: new Date('2014-03-21T00:00:00Z'), gender: 'MALE', accountStatus: 'ACTIVE', lastLoginAt: null },
    ]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    expect(ws.getCell('B4').value).toBe('THCS260001');
    expect(ws.getCell('D4').value).toBe('21/03/2014');
  });
});

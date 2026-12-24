import * as ExcelJS from 'exceljs';
import type { Gender } from '@prisma/client';
import { IMPORT_PASSWORD_PATTERN, NAME_PATTERN } from '../students/dto/students.dto';
import { normalizeName } from '../common/utils/text';
import { contactColumn, contactFromCells, type ContactColumn, type Guardian } from '../students/contact';
import type { NewStudentRow } from '../students/students.service';

/** Excel ↔ danh sách lớp. Hàm thuần (không DB) để kiểm thử độc lập. */

export const MAX_IMPORT_ROWS = 200;

export interface ParsedRow extends NewStudentRow {
  row: number;
}
export interface RowError {
  row: number;
  message: string;
}
export interface ParseResult {
  rows: ParsedRow[];
  errors: RowError[];
}

const HEADER_MATCHERS: Record<'name' | 'dob' | 'gender' | 'code' | 'password', RegExp> = {
  name: /^(họ\s*(và)?\s*tên|ho\s*(va)?\s*ten|(tên|ten)\s*(học\s*sinh|hoc\s*sinh|hs)$|^(tên|ten)$|họ tên học sinh|full\s*name|name$)/i,
  dob: /^(ngày\s*sinh|ngay\s*sinh)/i,
  gender: /^(giới\s*tính|gioi\s*tinh)/i,
  code: /^(mhs$|mã$|ma$|mã\s*(học\s*sinh|hs)|ma\s*(hoc\s*sinh|hs)|tên\s*đăng\s*nhập|ten\s*dang\s*nhap|username)/i,
  password: /^(mật\s*khẩu|mat\s*khau|password|mk$)/i,
};

export function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('text' in v && typeof v.text === 'string') return v.text;
    if ('result' in v) return cellText(v.result as ExcelJS.CellValue);
  }
  return String(v).trim();
}

/** Ngày sinh: ô kiểu Date, hoặc chuỗi dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd. */
export function parseBirthDate(v: ExcelJS.CellValue, now = new Date()): Date | null | 'invalid' {
  if (v === null || v === undefined || v === '') return null;
  let d: Date | null = null;
  if (v instanceof Date) {
    d = new Date(Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()));
  } else {
    const s = cellText(v);
    if (!s) return null;
    let y: number, mo: number, day: number;
    let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
    if (m) [day, mo, y] = [+m[1], +m[2], +m[3]];
    else if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) [y, mo, day] = [+m[1], +m[2], +m[3]];
    else return 'invalid';
    d = new Date(Date.UTC(y, mo - 1, day));
    // Ngày phải tồn tại thật: 31/02 hay tháng 13 sẽ bị Date "tràn" sang ngày khác
    if (d.getUTCFullYear() !== y || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== day) return 'invalid';
  }
  if (!d || Number.isNaN(d.getTime())) return 'invalid';
  const year = d.getUTCFullYear();
  if (year < now.getUTCFullYear() - 30 || year > now.getUTCFullYear() - 5) return 'invalid';
  return d;
}

export function parseGender(v: string): Gender | null | 'invalid' {
  const s = v.trim().toLowerCase().normalize('NFC');
  if (!s) return null;
  if (['nam', 'm', 'male'].includes(s)) return 'MALE';
  if (['nữ', 'nu', 'f', 'female'].includes(s)) return 'FEMALE';
  if (['khác', 'khac', 'other'].includes(s)) return 'OTHER';
  return 'invalid';
}

export async function parseRosterWorkbook(buffer: Buffer, now = new Date()): Promise<ParseResult> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    return { rows: [], errors: [{ row: 0, message: 'Không đọc được file. Hãy dùng file .xlsx (Excel 2007 trở lên).' }] };
  }
  const ws = wb.worksheets[0];
  if (!ws) return { rows: [], errors: [{ row: 0, message: 'File không có trang tính nào' }] };

  // Tìm dòng tiêu đề trong 10 dòng đầu (cho phép file có tiêu đề/tên trường phía trên)
  let headerRow = 0;
  const cols: Partial<Record<keyof typeof HEADER_MATCHERS, number>> = {};
  let contactCols: Partial<Record<ContactColumn, number>> = {};
  for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
    const row = ws.getRow(r);
    contactCols = {};
    row.eachCell((cell, colNumber) => {
      const text = cellText(cell.value).replace(/\(.*\)|\*/g, '').trim();
      // Xét cột gia đình trước: "Họ tên bố" không phải tên học sinh
      const contact = contactColumn(text);
      if (contact) {
        if (contact !== 'skip') contactCols[contact] ??= colNumber;
        return;
      }
      for (const [key, re] of Object.entries(HEADER_MATCHERS) as [keyof typeof HEADER_MATCHERS, RegExp][]) {
        if (cols[key] === undefined && re.test(text)) cols[key] = colNumber;
      }
    });
    if (cols.name !== undefined) {
      headerRow = r;
      break;
    }
  }
  if (!headerRow || cols.name === undefined) {
    return { rows: [], errors: [{ row: 0, message: 'Không tìm thấy cột tên học sinh ("Họ và tên" hoặc "Tên học sinh") trong 10 dòng đầu.' }] };
  }

  const rows: ParsedRow[] = [];
  const errors: RowError[] = [];
  const seenCodes = new Map<string, number>();

  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const rawName = normalizeName(cellText(row.getCell(cols.name).value));
    const rawCode = cols.code ? cellText(row.getCell(cols.code).value).toUpperCase() : '';
    if (!rawName && !rawCode) continue; // dòng trống

    const rowErrors: string[] = [];
    if (rawName.length < 2 || rawName.length > 120 || !NAME_PATTERN.test(rawName)) {
      rowErrors.push('Họ tên không hợp lệ');
    }
    const dob = cols.dob ? parseBirthDate(row.getCell(cols.dob).value, now) : null;
    if (dob === 'invalid') rowErrors.push('Ngày sinh không hợp lệ (dd/mm/yyyy)');
    const gender = cols.gender ? parseGender(cellText(row.getCell(cols.gender).value)) : null;
    if (gender === 'invalid') rowErrors.push('Giới tính phải là Nam, Nữ hoặc Khác');
    if (rawCode) {
      if (!/^[A-Z0-9]{3,32}$/.test(rawCode)) rowErrors.push('Mã học sinh gồm 3–32 chữ in hoa hoặc số');
      else if (seenCodes.has(rawCode)) rowErrors.push(`Mã học sinh trùng với dòng ${seenCodes.get(rawCode)}`);
      else seenCodes.set(rawCode, r);
    }
    const password = cols.password ? cellText(row.getCell(cols.password).value) : '';
    if (password && !IMPORT_PASSWORD_PATTERN.test(password)) rowErrors.push('Mật khẩu cần 4–64 ký tự, không có khoảng trắng');

    const { contact, errors: contactErrors } = contactFromCells((c) => (contactCols[c] ? cellText(row.getCell(contactCols[c]).value) : ''));
    rowErrors.push(...contactErrors);

    if (rowErrors.length) errors.push({ row: r, message: rowErrors.join('; ') });
    else
      rows.push({
        row: r,
        fullName: rawName,
        dateOfBirth: dob as Date | null,
        gender: gender as Gender | null,
        studentCode: rawCode || null,
        password: password || null,
        contact,
      });
  }

  if (rows.length + errors.length === 0) errors.push({ row: 0, message: 'File không có dòng dữ liệu học sinh nào' });
  if (rows.length + errors.length > MAX_IMPORT_ROWS) {
    errors.unshift({ row: 0, message: `Mỗi lần nhập tối đa ${MAX_IMPORT_ROWS} học sinh` });
  }
  return { rows, errors };
}

function styleHeader(row: ExcelJS.Row): void {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF12213A' } };
  row.alignment = { vertical: 'middle', wrapText: true };
  row.height = 30;
}

export async function buildRosterTemplate(className: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'TeacherOS';
  const ws = wb.addWorksheet('Danh sách');
  // Bố cục quen thuộc của giáo viên: STT | MHS | Tên học sinh | Mật khẩu (Ngày sinh, Giới tính tùy chọn)
  ws.columns = [
    { header: 'STT', key: 'stt', width: 6 },
    { header: 'MHS', key: 'code', width: 12 },
    { header: 'Tên học sinh', key: 'name', width: 32 },
    { header: 'Mật khẩu', key: 'password', width: 14 },
    { header: 'Ngày sinh', key: 'dob', width: 14 },
    { header: 'Giới tính', key: 'gender', width: 11 },
    { header: 'Phụ huynh', key: 'parent', width: 26 },
    { header: 'Quan hệ', key: 'relation', width: 12 },
    { header: 'SĐT phụ huynh', key: 'parentPhone', width: 16 },
    { header: 'SĐT học sinh', key: 'phone', width: 16 },
    { header: 'Địa chỉ', key: 'address', width: 34 },
  ];
  styleHeader(ws.getRow(1));
  ws.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };
  for (const k of ['code', 'password', 'dob', 'parentPhone', 'phone']) ws.getColumn(k).numFmt = '@';
  ['stt', 'code', 'password'].forEach((k) => (ws.getColumn(k).alignment = { horizontal: 'center' }));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = 'A1:K1';

  const guide = wb.addWorksheet('Hướng dẫn');
  guide.getColumn(1).width = 100;
  [
    `Mẫu nhập danh sách học sinh lớp ${className} — TeacherOS`,
    '',
    '• Chỉ cột "Tên học sinh" là bắt buộc. Mỗi dòng một học sinh, tối đa 200 dòng.',
    '• MHS (mã học sinh) là tên đăng nhập của học sinh, 3–32 chữ hoặc số, ví dụ 6101. Để trống thì hệ thống tự cấp mã.',
    '• Mật khẩu: thầy/cô có thể đặt sẵn (4–64 ký tự, không khoảng trắng). Để trống thì hệ thống tự sinh.',
    '  Học sinh sẽ được yêu cầu đổi mật khẩu ở lần đăng nhập đầu tiên.',
    '• Ngày sinh nhập dạng 21/03/2014. Giới tính: Nam, Nữ hoặc Khác.',
    '• Mã học sinh: để trống để hệ thống tự sinh. Nếu điền mã của một học sinh đã có tài khoản (năm trước),',
    '  học sinh đó sẽ được ghi danh vào lớp mà không tạo tài khoản mới.',
    '• Phụ huynh, Quan hệ, SĐT, Địa chỉ: không bắt buộc. Muốn ghi cả bố và mẹ, dùng các cột "Họ tên bố", "SĐT bố", "Họ tên mẹ", "SĐT mẹ".',
    '• Bổ sung liên hệ cho học sinh đã có trong lớp: điền đúng mã học sinh cùng tên và cột liên hệ, rồi nhập lại file.',
    '• Sau khi nhập, hệ thống hiển thị phiếu tài khoản (mã + mật khẩu tạm) MỘT LẦN để thầy/cô in hoặc tải về.',
  ].forEach((line, i) => {
    guide.getCell(i + 1, 1).value = line;
  });
  guide.getRow(1).font = { bold: true, size: 13 };

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export interface RosterExportRow {
  studentNumber: number | null;
  studentCode: string;
  fullName: string;
  dateOfBirth: Date | null;
  gender: Gender | null;
  accountStatus: string;
  lastLoginAt: Date | null;
  guardians?: Guardian[];
}

const GENDER_VI: Record<Gender, string> = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' };
const fmtDate = (d: Date | null) =>
  d ? `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}` : '';

export async function buildRosterExport(title: string, rows: RosterExportRow[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'TeacherOS';
  const ws = wb.addWorksheet('Danh sách lớp');
  ws.mergeCells('A1:I1');
  ws.getCell('A1').value = title;
  ws.getCell('A1').font = { bold: true, size: 14 };
  ws.addRow([]);
  const header = ws.addRow(['STT', 'Mã học sinh', 'Họ và tên', 'Ngày sinh', 'Giới tính', 'Tài khoản', 'Lần đăng nhập gần nhất', 'Phụ huynh', 'SĐT phụ huynh']);
  styleHeader(header);
  rows.forEach((r, i) => {
    ws.addRow([
      i + 1,
      r.studentCode,
      r.fullName,
      fmtDate(r.dateOfBirth),
      r.gender ? GENDER_VI[r.gender] : '',
      r.accountStatus === 'ACTIVE' ? 'Đang hoạt động' : 'Ngừng kích hoạt',
      r.lastLoginAt ? r.lastLoginAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'Chưa đăng nhập',
      (r.guardians ?? []).filter((g) => g.name).map((g) => (g.relation ? `${g.name} (${g.relation})` : g.name)).join('; '),
      (r.guardians ?? []).filter((g) => g.phone).map((g) => g.phone).join('; '),
    ]);
  });
  [6, 16, 32, 14, 10, 18, 24, 34, 24].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

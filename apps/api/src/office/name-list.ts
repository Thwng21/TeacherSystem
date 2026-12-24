import * as ExcelJS from 'exceljs';
import { cellText, parseBirthDate, parseGender } from '../classes/roster-excel';
import { normalizeName } from '../common/utils/text';
import { contactColumn, contactFromCells, type ContactColumn, type Guardian } from '../students/contact';

/** Đọc danh sách tên từ Excel để in giấy tờ. Không ghi vào hệ thống. Hàm thuần để kiểm thử độc lập. */

export const MAX_NAMES = 1000;

export interface ListedPerson {
  fullName: string;
  className: string;
  studentCode: string;
  dateOfBirth: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  address: string | null;
  guardian: Guardian | null;
}

type Col = 'name' | 'first' | 'last' | 'class' | 'dob' | 'gender' | 'code';

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\(.*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

function columnOf(header: string): Col | null {
  const t = plain(header);
  if (/^(ho dem|ho lot|ho va (ten )?dem|ho va ten lot|ho ten dem|ho|ho va chu dem|ho va chu lot)$/.test(t)) return 'last';
  if (/^ten$/.test(t)) return 'first';
  if (/^(ho va ten|ho ten|ten hoc sinh|ten hs|hoc sinh|full ?name|name)( (hoc sinh|hs|em))?$/.test(t)) return 'name';
  if (/^(lop|ten lop|lop hoc|class)$/.test(t)) return 'class';
  if (/^(ngay sinh|ngay thang nam sinh|sinh ngay|ns)/.test(t)) return 'dob';
  if (/^(gioi tinh|gt|phai)$/.test(t)) return 'gender';
  if (/^(mhs|ma|ma hs|ma hoc sinh|ma dinh danh|so bao danh|sbd)$/.test(t)) return 'code';
  return null;
}

const looksLikeName = (s: string) => /^[\p{L}\p{M}' .-]{2,120}$/u.test(s) && /\s/.test(s.trim());

export async function parseNameList(buffer: Buffer): Promise<{ people: ListedPerson[]; notes: string[] } | { error: string }> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    return { error: 'Không đọc được file. Hãy lưu lại dạng .xlsx (Excel 2007 trở lên) rồi thử lại.' };
  }
  const notes: string[] = [];
  const people: ListedPerson[] = [];
  let full = false;
  // Mỗi trang tính có thể là một lớp
  for (const ws of wb.worksheets) {
    if (ws.state !== 'visible') continue;
    let cols: Partial<Record<Col, number>> = {};
    let contacts: Partial<Record<ContactColumn, number>> = {};
    let start = 0;
    for (let r = 1; r <= Math.min(15, ws.rowCount); r++) {
      const c: typeof cols = {};
      const k: typeof contacts = {};
      ws.getRow(r).eachCell((cell, n) => {
        const text = cellText(cell.value).trim();
        const contact = contactColumn(text);
        if (contact) {
          if (contact !== 'skip') k[contact] ??= n;
          return;
        }
        const col = columnOf(text);
        if (col) c[col] ??= n;
      });
      // "Họ và tên" gộp hai cột: ô tiêu đề trộn, cột kế bên để trống tiêu đề
      if (c.name || c.first) {
        cols = c;
        contacts = k;
        start = r + 1;
        break;
      }
    }
    if (!start) {
      // Không có dòng tiêu đề: lấy cột có nhiều ô giống họ tên nhất
      const score = new Map<number, number>();
      ws.eachRow((row) => row.eachCell((cell, n) => looksLikeName(cellText(cell.value)) && score.set(n, (score.get(n) ?? 0) + 1)));
      const best = [...score].sort((a, b) => b[1] - a[1])[0];
      if (!best) continue;
      cols = { name: best[0] };
      start = 1;
      notes.push(`Trang “${ws.name}” không có dòng tiêu đề, đã lấy cột ${ws.getColumn(best[0]).letter} làm họ tên.`);
    }
    // Ô tiêu đề "Họ và tên" trộn hai cột: cột bên phải chứa tên
    const nameCell = cols.name ? ws.getCell(start - 1 || 1, cols.name) : null;
    const split = !!cols.name && start > 1 && !!nameCell?.isMerged && ws.getCell(start - 1, cols.name + 1).master === nameCell.master;
    const headless = start === 1;
    let badDates = 0;
    for (let r = start; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const get = (n?: number) => (n ? cellText(row.getCell(n).value).trim() : '');
      const raw = cols.name ? (split ? `${get(cols.name)} ${get(cols.name + 1)}` : get(cols.name)) : `${get(cols.last)} ${get(cols.first)}`;
      const fullName = normalizeName(raw).slice(0, 120);
      // Bỏ dòng trống, dòng tổng cộng, dòng ghi chú cuối bảng
      if (!/\p{L}/u.test(fullName) || /\d|[:]/.test(fullName) || /^(tổng|cộng|danh sách|người lập|hiệu trưởng|giáo viên|ghi chú)/i.test(fullName)) continue;
      if (headless && !looksLikeName(fullName)) continue;
      if (people.length >= MAX_NAMES) {
        full = true;
        break;
      }
      const dob = cols.dob ? parseBirthDate(row.getCell(cols.dob).value) : null;
      if (dob === 'invalid') badDates++;
      const gender = cols.gender ? parseGender(get(cols.gender)) : null;
      const { contact } = contactFromCells((c) => get(contacts[c]));
      people.push({
        fullName,
        className: normalizeName(get(cols.class)).slice(0, 60),
        studentCode: get(cols.code).slice(0, 32),
        dateOfBirth: dob && dob !== 'invalid' ? dob.toISOString().slice(0, 10) : null,
        gender: gender === 'invalid' ? null : gender,
        address: contact?.address ?? null,
        guardian: contact?.guardians?.find((g) => g.name) ?? null,
      });
    }
    if (badDates) notes.push(`Trang “${ws.name}” có ${badDates} ngày sinh không đọc được, đã để trống.`);
  }
  if (!people.length) return { error: 'Không tìm thấy họ tên nào trong file. File cần có cột “Họ và tên”.' };
  if (full) notes.push(`Chỉ lấy ${MAX_NAMES} em đầu tiên.`);
  return { people, notes };
}

export async function buildNameTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Danh sách');
  const head = ws.addRow(['STT', 'Họ và tên', 'Lớp', 'Ngày sinh', 'Giới tính', 'Họ tên phụ huynh', 'Quan hệ', 'Địa chỉ']);
  head.font = { bold: true };
  head.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } }));
  ws.addRow([1, 'Nguyễn Văn An', '8A1', '21/03/2013', 'Nam', 'Nguyễn Văn Bình', 'Bố', '12 Trần Phú']);
  ws.addRow([2, 'Lê Thị Hoa', '8A1', '05/09/2013', 'Nữ', 'Trần Thị Mai', 'Mẹ', '']);
  [6, 28, 10, 14, 10, 28, 12, 36].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  ws.getColumn(4).numFmt = '@';
  return Buffer.from(await wb.xlsx.writeBuffer());
}

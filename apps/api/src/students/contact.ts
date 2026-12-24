import type { Prisma } from '@prisma/client';
import { normalizeName } from '../common/utils/text';

/** Liên hệ gia đình của học sinh. Hàm thuần (không DB) để kiểm thử độc lập. */

export const MAX_GUARDIANS = 4;

export interface Guardian {
  relation: string;
  name: string;
  phone: string;
}
export interface StudentContactData {
  phone: string | null;
  address: string | null;
  note: string | null;
  guardians: Guardian[];
}

/**
 * Số điện thoại Việt Nam về dạng 0xxxxxxxxx: bỏ dấu cách, chấm, gạch; +84 thành 0;
 * bù số 0 đầu mà Excel hay làm mất. '' = trống, null = sai.
 */
export function cleanPhone(v: string): string | null {
  let s = v.replace(/[\s.()-]/g, '');
  if (!s) return '';
  s = s.replace(/^(\+84|0084)0?/, '0').replace(/^84(?=\d{9}$)/, '0');
  if (/^[2-9]\d{8}$/.test(s)) s = `0${s}`;
  return /^0\d{9,10}$/.test(s) ? s : null;
}

/** Đọc dữ liệu JSON trong DB, bỏ phần không đúng dạng. */
export function readGuardians(v: Prisma.JsonValue | undefined): Guardian[] {
  if (!Array.isArray(v)) return [];
  const str = (x: unknown) => (typeof x === 'string' ? x : '');
  return v
    .filter((g): g is Prisma.JsonObject => !!g && typeof g === 'object' && !Array.isArray(g))
    .map((g) => ({ relation: str(g.relation), name: str(g.name), phone: str(g.phone) }))
    .filter((g) => g.name || g.phone);
}

const strip = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export type ContactColumn = 'phone' | 'address' | 'gName' | 'gPhone' | 'gRelation' | 'fName' | 'fPhone' | 'mName' | 'mPhone';

/** Nhận ra cột liên hệ trong file Excel. 'skip' = cột về gia đình nhưng không dùng (nghề nghiệp bố…), không được nhầm là tên học sinh. */
export function contactColumn(header: string): ContactColumn | 'skip' | null {
  const t = strip(header);
  if (!t) return null;
  if (/^dia chi/.test(t)) return 'address';
  const who = /\b(bo|cha)\b/.test(t) ? 'f' : /\bme\b/.test(t) ? 'm' : /phu huynh|giam ho|\bph\b/.test(t) ? 'g' : null;
  const both = /\b(bo|cha)\b.*\bme\b/.test(t);
  const side = both ? 'g' : who;
  if (/\b(sdt|dt|dien thoai|phone|di dong|zalo)\b/.test(t)) {
    if (!side && /hoc sinh|\bhs\b/.test(t)) return 'phone';
    return `${side ?? 'g'}Phone`;
  }
  if (/^quan he/.test(t)) return 'gRelation';
  if (!side) return null;
  if (/^(ho (va )?ten |ten )?(phu huynh|ph|bo|cha|me|bo me|cha me|nguoi giam ho|giam ho)( hoc sinh| hs)?$/.test(t)) return `${side}Name`;
  return 'skip';
}

/** Ghép các ô liên hệ của một dòng. errors: lý do sai để báo theo dòng. */
export function contactFromCells(cell: (c: ContactColumn) => string): { contact: Partial<StudentContactData> | null; errors: string[] } {
  const errors: string[] = [];
  const phone = (c: ContactColumn, label: string) => {
    const p = cleanPhone(cell(c));
    if (p === null) errors.push(`Số điện thoại ${label} không hợp lệ`);
    return p ?? '';
  };
  const name = (c: ContactColumn) => normalizeName(cell(c)).slice(0, 120);
  const guardians = [
    { relation: 'Bố', name: name('fName'), phone: phone('fPhone', 'của bố') },
    { relation: 'Mẹ', name: name('mName'), phone: phone('mPhone', 'của mẹ') },
    { relation: normalizeName(cell('gRelation')).slice(0, 30), name: name('gName'), phone: phone('gPhone', 'phụ huynh') },
  ].filter((g) => g.name || g.phone);
  const own = phone('phone', 'học sinh');
  const address = normalizeName(cell('address')).slice(0, 255);
  const contact: Partial<StudentContactData> = {
    ...(own ? { phone: own } : null),
    ...(address ? { address } : null),
    ...(guardians.length ? { guardians } : null),
  };
  return { contact: Object.keys(contact).length ? contact : null, errors };
}

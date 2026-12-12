/** Tiện ích ngày cho thời khóa biểu. Ngày luôn ở dạng chuỗi YYYY-MM-DD (giờ Việt Nam). */

const TZ = 'Asia/Ho_Chi_Minh';
const DAY = 86_400_000;

export function todayYmd(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const parse = (ymd: string) => new Date(`${ymd}T00:00:00.000Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(ymd: string, n: number): string {
  return fmt(new Date(parse(ymd).getTime() + n * DAY));
}

/** Thứ Hai của tuần chứa ngày. */
export function startOfWeek(ymd: string): string {
  const dow = parse(ymd).getUTCDay(); // 0 = CN
  return addDays(ymd, dow === 0 ? -6 : 1 - dow);
}

export function weekDays(monday: string, count = 7): string[] {
  return Array.from({ length: count }, (_, i) => addDays(monday, i));
}

const DOW_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const DOW_LONG = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

export function dowShort(ymd: string): string {
  return DOW_SHORT[parse(ymd).getUTCDay()];
}
export function dowLong(ymd: string): string {
  return DOW_LONG[parse(ymd).getUTCDay()];
}
/** "14/12" */
export function dayMonth(ymd: string): string {
  return `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;
}
/** "14/12/2026" */
export function dmy(ymd: string): string {
  return `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;
}

/** Số tuần ISO — tiện đối chiếu với phân phối chương trình. */
export function isoWeek(ymd: string): number {
  const d = parse(ymd);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - yearStart) / DAY + 1) / 7);
}

/** "07:00" ISO (giờ VN) → chuỗi giờ địa phương "HH:mm" */
export function hhmm(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
}
/** ISO → YYYY-MM-DD theo giờ VN */
export function ymdOf(iso: string): string {
  return todayYmd(new Date(iso));
}

/** Bảng màu cho lớp: ổn định theo id lớp. */
const CLASS_COLORS = [
  { bg: 'bg-sky-100', border: 'border-sky-600', text: 'text-sky-600', dot: 'bg-sky-600' },
  { bg: 'bg-coral-100', border: 'border-coral-600', text: 'text-coral-600', dot: 'bg-coral-600' },
  { bg: 'bg-leaf-100', border: 'border-leaf-600', text: 'text-leaf-600', dot: 'bg-leaf-600' },
  { bg: 'bg-grape-100', border: 'border-grape-600', text: 'text-grape-600', dot: 'bg-grape-600' },
  { bg: 'bg-teal-100', border: 'border-teal-600', text: 'text-teal-600', dot: 'bg-teal-600' },
  { bg: 'bg-rose-100', border: 'border-rose-600', text: 'text-rose-600', dot: 'bg-rose-600' },
  { bg: 'bg-amber-100', border: 'border-amber-600', text: 'text-amber-600', dot: 'bg-amber-600' },
  { bg: 'bg-chalk-100', border: 'border-chalk-700', text: 'text-chalk-700', dot: 'bg-chalk-700' },
] as const;

export type ClassColor = (typeof CLASS_COLORS)[number];

export function classColor(classId: string): ClassColor {
  let h = 0;
  for (let i = 0; i < classId.length; i++) h = (h * 31 + classId.charCodeAt(i)) >>> 0;
  return CLASS_COLORS[h % CLASS_COLORS.length];
}

export const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export const MORNING = [1, 2, 3, 4, 5];
export const AFTERNOON = [6, 7, 8, 9, 10];

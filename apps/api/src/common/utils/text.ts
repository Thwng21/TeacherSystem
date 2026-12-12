/** Chuẩn hóa họ tên tiếng Việt: Unicode NFC, gộp khoảng trắng. Không đổi chữ hoa/thường người dùng nhập. */
export function normalizeName(value: string): string {
  return value.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Tên (từ cuối cùng) — dùng để sắp xếp danh sách lớp theo thói quen Việt Nam. */
export function givenName(fullName: string): string {
  const parts = normalizeName(fullName).split(' ');
  return parts[parts.length - 1] ?? '';
}

const viCollator = new Intl.Collator('vi', { sensitivity: 'base' });

/** So sánh theo tên trước, rồi họ đệm — "Nguyễn Văn An" đứng trước "Lê Thị Bình". */
export function compareVietnameseNames(a: string, b: string): number {
  const byGiven = viCollator.compare(givenName(a), givenName(b));
  return byGiven !== 0 ? byGiven : viCollator.compare(normalizeName(a), normalizeName(b));
}

/** Ngày hôm nay theo múi giờ cho trước, dạng Date UTC 00:00 — khớp với cột kiểu DATE. */
export function todayInTimezone(timeZone = 'Asia/Ho_Chi_Minh', now = new Date()): Date {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return new Date(`${ymd}T00:00:00.000Z`);
}

/** "HH:mm" hiện tại theo múi giờ. */
export function nowTimeInTimezone(timeZone = 'Asia/Ho_Chi_Minh', now = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
}

/**
 * Một ô CSV an toàn: đặt trong ngoặc kép, nhân đôi dấu ngoặc kép, và chặn "CSV injection" —
 * giá trị bắt đầu bằng = + - @ (hoặc tab/xuống dòng) bị Excel hiểu là công thức nên được thêm dấu ' phía trước.
 * Số thuần (kể cả số âm như -1,5) giữ nguyên.
 */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export const csvRow = (cells: unknown[], sep = ';') => cells.map(csvCell).join(sep);

/**
 * Mã học sinh: {MÃ_TRƯỜNG}{YY}{NNNN}
 *   - MÃ_TRƯỜNG: schools.code (2–10 ký tự in hoa/số)
 *   - YY: 2 số cuối năm bắt đầu năm học học sinh được tạo tài khoản
 *   - NNNN: số thứ tự tăng dần trong (trường, YY), tối thiểu 4 chữ số
 * Ví dụ: THCS260001. Không chứa thông tin cá nhân, dễ đọc cho học sinh nhỏ tuổi.
 */
export const STUDENT_CODE_PATTERN = /^[A-Z0-9]{3,32}$/;
const SEQ_WIDTH = 4;

export function buildStudentCodePrefix(schoolCode: string, academicYearStart: Date): string {
  const yy = String(academicYearStart.getUTCFullYear()).slice(-2);
  return `${schoolCode.toUpperCase()}${yy}`;
}

/** Số thứ tự kế tiếp dựa trên mã lớn nhất hiện có cùng tiền tố (mã do người dùng tự nhập có thể không theo mẫu). */
export function nextStudentSequence(prefix: string, existingCodes: Iterable<string>): number {
  let max = 0;
  for (const code of existingCodes) {
    if (!code.startsWith(prefix)) continue;
    const suffix = code.slice(prefix.length);
    if (!/^\d+$/.test(suffix)) continue;
    max = Math.max(max, Number(suffix));
  }
  return max + 1;
}

export function formatStudentCode(prefix: string, sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1) throw new Error('Số thứ tự mã học sinh không hợp lệ');
  return `${prefix}${String(sequence).padStart(SEQ_WIDTH, '0')}`;
}

export function normalizeStudentCode(code: string): string {
  return code.trim().toUpperCase();
}

/** Mã lớp ngẫu nhiên 6 ký tự — chỉ để nhận diện lớp, KHÔNG dùng để xác thực. */
const CLASS_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function generateClassCode(random: (max: number) => number, length = 6): string {
  let out = '';
  for (let i = 0; i < length; i++) out += CLASS_CODE_ALPHABET[random(CLASS_CODE_ALPHABET.length)];
  return out;
}

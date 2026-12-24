import { foldVi } from './library-catalog';

interface StudentKey {
  studentId: string;
  studentCode: string;
  fullName: string;
}
const codeKey = (s: string) => foldVi(s).replace(/[^a-z0-9]/g, '');
const nameKey = (s: string) => foldVi(s).replace(/\s+/g, ' ').trim();

/** Tìm theo mã học sinh (gõ vài số cuối cũng được) hoặc theo tên không dấu; kết quả khớp nhất đứng đầu. */
export function searchStudents<T extends StudentKey>(rows: T[], query: string): T[] {
  const name = nameKey(query);
  const code = codeKey(query);
  if (!name) return rows;
  const words = name.split(' ');
  const ranked = rows.flatMap((r, i) => {
    const c = codeKey(r.studentCode);
    const n = nameKey(r.fullName);
    const parts = n.split(' ');
    let rank = -1;
    if (code && c === code) rank = 0;
    else if (code && /\d/.test(code) && c.endsWith(code)) rank = 1;
    else if (parts[parts.length - 1].startsWith(name)) rank = 2;
    else if (code && c.includes(code)) rank = 3;
    else if (words.every((w) => parts.some((p) => p.startsWith(w)))) rank = 4;
    return rank < 0 ? [] : [{ r, rank, i }];
  });
  return ranked.sort((a, b) => a.rank - b.rank || a.i - b.i).map((x) => x.r);
}

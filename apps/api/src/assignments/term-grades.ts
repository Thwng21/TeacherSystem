import type { AssessmentKind } from '@teacheros/shared';

/** Quy tắc học kỳ dùng chung cho Sổ điểm của giáo viên và bảng tổng kết của phụ huynh, để hai nơi luôn khớp nhau. */

export interface TermLike {
  id: string;
  name: string;
  startDate: Date;
}
export interface Average {
  value: number | null;
  /** true = đủ thường xuyên, giữa kỳ, cuối kỳ nên là ĐTB chính thức */
  complete: boolean;
}

const byStart = <T extends TermLike>(terms: T[]) => [...terms].sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

/** Học kỳ của một cột điểm: học kỳ đã ghi sẵn (điểm miệng), không có thì theo ngày; ngày nghỉ giữa kỳ tính cho học kỳ vừa qua. */
export function termOf<T extends TermLike>(terms: T[], date: Date, hint?: string | null): T | null {
  const list = byStart(terms);
  return list.find((t) => t.id === hint) ?? [...list].reverse().find((t) => t.startDate <= date) ?? list[0] ?? null;
}

/** Cột “Kiểm tra miệng” ghi sẵn học kỳ trong bố cục. */
export const termHint = (paperLayout: unknown): string | null => ((paperLayout ?? {}) as { termId?: string }).termId || null;

/** ĐTB môn học kỳ theo TT22 (quy về thang 10); thiếu điểm GK hoặc CK → tính trung bình cộng các điểm hiện có. */
export function termAverage(columns: { kind: AssessmentKind }[], scores: { score10: number | null }[]): { value: number | null; complete: boolean } {
  const tx: number[] = [];
  const gk: number[] = [];
  const ck: number[] = [];
  columns.forEach((c, i) => {
    const v = scores[i]?.score10;
    if (v === null || v === undefined) return;
    if (c.kind === 'GK') gk.push(v);
    else if (c.kind === 'CK') ck.push(v);
    else if (c.kind === 'TX') tx.push(v);
  });
  const avg = (xs: number[]) => xs.reduce((t, x) => t + x, 0) / xs.length;
  if (gk.length && ck.length && tx.length) {
    return { value: Math.round(((tx.reduce((t, x) => t + x, 0) + 2 * avg(gk) + 3 * avg(ck)) / (tx.length + 5)) * 10) / 10, complete: true };
  }
  const all = [...tx, ...gk, ...ck];
  return { value: all.length ? Math.round(avg(all) * 10) / 10 : null, complete: false };
}

/** ĐTB cả năm theo TT22: (học kỳ I + 2 × học kỳ II) / 3; chỉ khi cả hai học kỳ đã đủ điểm. */
export function yearAverage(terms: (Average | undefined)[]): number | null {
  if (terms.length !== 2 || terms.some((t) => !t?.complete || t.value === null)) return null;
  return Math.round(((terms[0]!.value! + 2 * terms[1]!.value!) / 3) * 10) / 10;
}

/** Trung bình từng học kỳ, cả năm, và một con số chung cho trang Phân tích. */
export function summarizeTerms(terms: TermLike[], columns: { kind: AssessmentKind; termId: string | null }[], scores: { score10: number | null }[]) {
  const pick = (id: string) => columns.map((c, i) => ({ c, s: scores[i] })).filter((x) => x.c.termId === id);
  const list = byStart(terms).map((t) => {
    const mine = pick(t.id);
    return [t.id, termAverage(mine.map((x) => x.c), mine.map((x) => x.s))] as const;
  });
  const year = yearAverage(list.map(([, a]) => a));
  const used = list.filter(([, a]) => a.value !== null);
  const all = termAverage(columns, scores);
  // Có điểm ở hai học kỳ mà chưa đủ để tính cả năm: trung bình gộp chỉ là tạm tính
  const average: Average = year !== null ? { value: year, complete: true } : used.length > 1 ? { value: all.value, complete: false } : all;
  return { terms: Object.fromEntries(list) as Record<string, Average>, year, average };
}

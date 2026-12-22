import { roundScore, type AssessmentKind } from '@teacheros/shared';
import { termAverage } from '../assignments/assignments.service';

export interface TableGrade {
  classId: string;
  teacherId: string;
  kind: AssessmentKind;
  score: number | null;
  absent: boolean;
  totalPoints: number;
  /** Ngày của cột điểm trong sổ: hạn nộp, không có thì ngày giao */
  date: Date;
}
export interface TableTerm {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date;
}
export interface TableGroup {
  classId: string;
  teacherId: string;
  className: string;
  subject: string;
  teacher: string;
  terms: TableTerm[];
}
export interface GradeCell {
  /** Thang 10; null = vắng */
  score: number | null;
  absent: boolean;
}
export interface GradeTermRow {
  name: string | null;
  tx: GradeCell[];
  gk: GradeCell[];
  ck: GradeCell[];
  average: number | null;
  /** true = đủ thường xuyên, giữa kỳ, cuối kỳ nên là ĐTB chính thức theo TT22 */
  complete: boolean;
}

/** Học kỳ chứa ngày d; ngày rơi vào kỳ nghỉ thì tính cho học kỳ vừa qua. */
const termOf = (terms: TableTerm[], d: Date) => [...terms].reverse().find((t) => t.startDate <= d) ?? terms[0] ?? null;

/**
 * Bảng tổng kết điểm cho phụ huynh: mỗi môn (lớp + giáo viên) một bảng, mỗi học kỳ một dòng.
 * Không gộp các môn với nhau vì trung bình chung sẽ không khớp sổ điểm của giáo viên nào.
 * `labels` là tên cột (TX1, GK…) của từng bài theo đúng thứ tự `grades`; null = không vào bảng.
 */
export function buildGradeTables(grades: TableGrade[], groups: TableGroup[]) {
  const labels: (string | null)[] = grades.map(() => null);
  const tables = groups.flatMap((g) => {
    const mine = grades
      .map((x, i) => ({ ...x, i }))
      .filter((x) => x.classId === g.classId && x.teacherId === g.teacherId && x.kind !== 'OTHER')
      .sort((a, b) => a.date.getTime() - b.date.getTime());
    if (!mine.length) return [];
    const terms = [...g.terms].sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
    const rows: GradeTermRow[] = [];
    for (const t of terms.length ? terms : [null]) {
      const list = t ? mine.filter((x) => termOf(terms, x.date) === t) : mine;
      if (!list.length) continue;
      const cells = (kind: AssessmentKind) => {
        const of = list.filter((x) => x.kind === kind);
        of.forEach((x, n) => {
          labels[x.i] = `${kind}${kind === 'TX' || of.length > 1 ? n + 1 : ''}${terms.length > 1 && t ? ` · ${t.name}` : ''}`;
        });
        return of.map((x) => ({ score: x.score === null ? null : roundScore((x.score / x.totalPoints) * 10), absent: x.absent && x.score === null }));
      };
      const [tx, gk, ck] = [cells('TX'), cells('GK'), cells('CK')];
      const avg = termAverage(
        [...tx.map(() => ({ kind: 'TX' as const })), ...gk.map(() => ({ kind: 'GK' as const })), ...ck.map(() => ({ kind: 'CK' as const }))],
        [...tx, ...gk, ...ck].map((c) => ({ score10: c.score })),
      );
      rows.push({ name: t?.name ?? null, tx, gk, ck, average: avg.value, complete: avg.complete });
    }
    // Cả năm theo TT22: (học kỳ I + 2 × học kỳ II) / 3, chỉ khi cả hai học kỳ đã đủ điểm
    const year = terms.length === 2 && rows.length === 2 && rows.every((r) => r.complete) ? Math.round(((rows[0].average! + 2 * rows[1].average!) / 3) * 10) / 10 : null;
    return [{ className: g.className, subject: g.subject, teacher: g.teacher, rows, year }];
  });
  return { tables, labels };
}

import type { AssessmentKind } from '@teacheros/shared';
import { buildGradeTables, type TableGrade, type TableGroup } from './grade-table';

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const terms = [
  { id: '2', name: 'Học kỳ II', startDate: day('2027-01-18'), endDate: day('2027-05-31') },
  { id: '1', name: 'Học kỳ I', startDate: day('2026-09-05'), endDate: day('2027-01-10') },
];
const group = (over: Partial<TableGroup> = {}): TableGroup => ({ classId: 'c', teacherId: 't', className: '6A1', subject: 'Tin học', teacher: 'A', terms, ...over });
const g = (kind: AssessmentKind, score: number | null, date: string, over: Partial<TableGrade> = {}): TableGrade => ({ classId: 'c', teacherId: 't', kind, score, absent: false, totalPoints: 10, date: day(date), ...over });
const hk = (m: string, tx: number, gk: number, ck: number) => [g('TX', tx, `${m}-20`), g('GK', gk, `${m}-21`), g('CK', ck, `${m}-22`)];

describe('bảng tổng kết điểm cho phụ huynh', () => {
  it('đánh số cột theo ngày, quy về thang 10, tính ĐTB đúng như sổ điểm', () => {
    const { tables, labels } = buildGradeTables([g('CK', 8, '2026-12-20'), g('TX', 18, '2026-10-10', { totalPoints: 20 }), g('TX', 8, '2026-09-10'), g('GK', 7, '2026-11-01')], [group()]);
    expect(labels).toEqual(['CK · Học kỳ I', 'TX2 · Học kỳ I', 'TX1 · Học kỳ I', 'GK · Học kỳ I']);
    expect(tables).toHaveLength(1);
    expect(tables[0].rows).toEqual([expect.objectContaining({ name: 'Học kỳ I', tx: [{ score: 8, absent: false }, { score: 9, absent: false }], average: 7.9, complete: true })]);
    expect(tables[0].year).toBeNull();
  });

  it('bài luyện tập không vào bảng, thiếu điểm thì là tạm tính', () => {
    const { tables, labels } = buildGradeTables([g('OTHER', 1, '2026-10-01'), g('TX', 8, '2026-10-02'), g('GK', 6, '2026-11-01')], [group()]);
    expect(labels[0]).toBeNull();
    expect(tables[0].rows[0]).toMatchObject({ average: 7, complete: false });
    expect(buildGradeTables([g('OTHER', 1, '2026-10-01')], [group()]).tables).toEqual([]);
  });

  it('đủ hai học kỳ mới có điểm cả năm, học kỳ II nhân đôi', () => {
    const t = buildGradeTables([...hk('2026-10', 6, 6, 6), ...hk('2027-03', 9, 9, 9)], [group()]).tables[0];
    expect(t.rows.map((r) => r.average)).toEqual([6, 9]);
    expect(t.year).toBe(8);
  });

  it('vắng không tính là 0; điểm trong kỳ nghỉ thuộc học kỳ vừa qua', () => {
    const t = buildGradeTables([g('TX', null, '2026-10-01', { absent: true }), g('TX', 8, '2027-01-12')], [group()]).tables[0];
    expect(t.rows).toHaveLength(1);
    expect(t.rows[0]).toMatchObject({ name: 'Học kỳ I', average: 8, tx: [{ score: null, absent: true }, { score: 8, absent: false }] });
  });

  it('không trộn điểm của môn khác, giáo viên khác', () => {
    const { tables } = buildGradeTables([g('TX', 10, '2026-10-01'), g('TX', 2, '2026-10-01', { teacherId: 't2' })], [group(), group({ teacherId: 't2', subject: 'Toán' })]);
    expect(tables.map((t) => [t.subject, t.rows[0].average])).toEqual([['Tin học', 10], ['Toán', 2]]);
  });

  it('năm học chưa chia học kỳ vẫn ra bảng', () => {
    const { tables, labels } = buildGradeTables([g('TX', 7, '2026-10-01')], [group({ terms: [] })]);
    expect(tables[0].rows[0]).toMatchObject({ name: null, average: 7 });
    expect(labels).toEqual(['TX1']);
  });
});

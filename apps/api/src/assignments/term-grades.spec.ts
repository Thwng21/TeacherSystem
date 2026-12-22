import type { AssessmentKind } from '@teacheros/shared';
import { summarizeTerms, termOf } from './term-grades';

const terms = [
  { id: 'b', name: 'Học kỳ II', startDate: new Date('2027-01-18') },
  { id: 'a', name: 'Học kỳ I', startDate: new Date('2026-09-05') },
];
const col = (kind: AssessmentKind, termId: string) => ({ kind, termId });
const pt = (...xs: (number | null)[]) => xs.map((score10) => ({ score10 }));

describe('sổ điểm theo học kỳ', () => {
  it('xếp cột vào học kỳ theo ngày; điểm miệng theo học kỳ đã ghi sẵn', () => {
    expect(termOf(terms, new Date('2026-08-20'))?.id).toBe('a');
    expect(termOf(terms, new Date('2027-01-12'))?.id).toBe('a');
    expect(termOf(terms, new Date('2027-02-01'))?.id).toBe('b');
    expect(termOf(terms, new Date('2027-02-01'), 'a')?.id).toBe('a');
    expect(termOf([], new Date())).toBeNull();
  });

  it('không gộp hai học kỳ vào một trung bình', () => {
    const cols = [col('TX', 'a'), col('GK', 'a'), col('CK', 'a'), col('TX', 'b'), col('GK', 'b'), col('CK', 'b')];
    const r = summarizeTerms(terms, cols, pt(6, 6, 6, 9, 9, 9));
    expect(r.terms).toEqual({ a: { value: 6, complete: true }, b: { value: 9, complete: true } });
    expect(r.year).toBe(8);
    expect(r.average).toEqual({ value: 8, complete: true });
  });

  it('học kỳ II mới có vài điểm: chưa có cả năm, con số chung là tạm tính', () => {
    const r = summarizeTerms(terms, [col('TX', 'a'), col('GK', 'a'), col('CK', 'a'), col('TX', 'b')], pt(6, 6, 6, 10));
    expect(r.year).toBeNull();
    expect(r.terms.b).toEqual({ value: 10, complete: false });
    expect(r.average.complete).toBe(false);
  });

  it('chỉ có điểm một học kỳ thì vẫn là ĐTB chính thức của học kỳ đó', () => {
    const r = summarizeTerms(terms, [col('TX', 'a'), col('GK', 'a'), col('CK', 'a'), col('TX', 'b')], pt(8, 7, 8, null));
    expect(r.average).toEqual(r.terms.a);
    expect(r.average.complete).toBe(true);
  });
});

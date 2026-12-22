import { Fragment } from 'react';
import { Badge } from '@/components/ui/badge';
import { fmtScore, scoreTone } from '@/features/assignments/shared-ui';
import { cn } from '@/lib/cn';
import { shortDate } from '@/lib/format';
import type { GradeCell, GradeTable, ParentView } from './api';

const LEVEL = (v: number) => (v >= 8 ? 'Tốt' : v >= 6.5 ? 'Khá' : v >= 5 ? 'Đạt' : 'Chưa đạt');
const cell = 'border border-ivory-300 px-1.5 py-2.5 text-center';
const head = cn(cell, 'bg-ivory-100 text-[13px] font-semibold leading-4 text-navy-900');

function Score({ c }: { c: GradeCell | undefined }) {
  if (!c) return <span className="text-subtle">–</span>;
  if (c.absent) return <span className="text-[13px] font-medium text-coral-600">Vắng</span>;
  return <span className={scoreTone(c.score)}>{fmtScore(c.score)}</span>;
}

/** Giữa kỳ, cuối kỳ thường chỉ một điểm; có bài kiểm tra bù thì hiện đủ các điểm. */
const Many = ({ list }: { list: GradeCell[] }) =>
  list.length ? (
    list.map((c, i) => (
      <Fragment key={i}>
        {i > 0 && <span className="text-subtle">; </span>}
        <Score c={c} />
      </Fragment>
    ))
  ) : (
    <Score c={undefined} />
  );

/** Bảng tổng kết kiểu sổ điểm: mỗi học kỳ một dòng, các cột thường xuyên, giữa kỳ, cuối kỳ, trung bình. */
export function GradeSummary({ t, showTeacher }: { t: GradeTable; showTeacher: boolean }) {
  const n = Math.max(1, ...t.rows.map((r) => r.tx.length));
  const partial = t.rows.some((r) => !r.complete);
  return (
    <figure>
      <figcaption className="mb-2 text-[14.5px]">
        <b className="text-navy-900">{t.subject ? `Môn ${t.subject}` : 'Bảng điểm'}</b>
        <span className="text-muted">
          {' '}
          · Lớp {t.className}
          {showTeacher && ` · ${t.teacher}`}
        </span>
      </figcaption>
      <div className="overflow-x-auto bg-white">
        <table className="w-full border-collapse text-[15px]">
          <thead>
            <tr>
              <th scope="col" rowSpan={2} className={cn(head, 'sticky left-0 z-10 min-w-[74px] text-left')}>
                Học kỳ
              </th>
              <th scope="colgroup" colSpan={n} className={head}>
                Thường xuyên
              </th>
              <th scope="col" rowSpan={2} className={cn(head, 'min-w-[44px]')}>
                Giữa kỳ
              </th>
              <th scope="col" rowSpan={2} className={cn(head, 'min-w-[44px]')}>
                Cuối kỳ
              </th>
              <th scope="col" rowSpan={2} className={cn(head, 'min-w-[64px] bg-sun-100')}>
                Trung bình
              </th>
            </tr>
            <tr>
              {Array.from({ length: n }, (_, i) => (
                <th key={i} scope="col" className={cn(head, 'min-w-[36px] py-1 text-[12px] font-medium text-muted')}>
                  {i + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular font-semibold">
            {t.rows.map((r, k) => (
              <tr key={k}>
                <th scope="row" className={cn(cell, 'sticky left-0 z-10 bg-white text-left text-[13.5px] font-semibold')}>
                  {r.name ?? 'Năm học'}
                </th>
                {Array.from({ length: n }, (_, i) => (
                  <td key={i} className={cell}>
                    <Score c={r.tx[i]} />
                  </td>
                ))}
                <td className={cell}>
                  <Many list={r.gk} />
                </td>
                <td className={cell}>
                  <Many list={r.ck} />
                </td>
                <td className={cn(cell, 'bg-sun-100/50 font-serif text-[18px] leading-5')}>
                  <span className={scoreTone(r.average)}>{fmtScore(r.average)}</span>
                  {r.average !== null && <span className="block font-sans text-[11.5px] font-medium text-muted">{r.complete ? LEVEL(r.average) : 'tạm tính'}</span>}
                </td>
              </tr>
            ))}
            {t.year !== null && (
              <tr>
                <th scope="row" colSpan={n + 3} className={cn(cell, 'bg-ivory-100 text-right text-[13.5px]')}>
                  Trung bình cả năm
                </th>
                <td className={cn(cell, 'bg-sun-100 font-serif text-[18px] leading-5')}>
                  <span className={scoreTone(t.year)}>{fmtScore(t.year)}</span>
                  <span className="block font-sans text-[11.5px] font-medium text-muted">{LEVEL(t.year)}</span>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[12.5px] text-muted">
        Điểm theo thang 10, chỉ gồm bài thầy cô đã trả. Giữa kỳ tính hệ số 2, cuối kỳ hệ số 3.
        {partial && ' “Tạm tính” là chưa đủ điểm thường xuyên, giữa kỳ và cuối kỳ nên còn thay đổi.'}
      </p>
    </figure>
  );
}

/** Từng bài: cho biết mỗi cột trong bảng tổng kết là bài nào, kèm nhận xét. */
export function GradeDetails({ grades }: { grades: ParentView['grades'] }) {
  return (
    <div className="overflow-x-auto bg-white">
      <table className="w-full border-collapse text-[14.5px]">
        <thead>
          <tr>
            <th scope="col" className={cn(head, 'w-[92px] text-left')}>
              Cột điểm
            </th>
            <th scope="col" className={cn(head, 'text-left')}>
              Tên bài và nhận xét
            </th>
            <th scope="col" className={cn(head, 'w-[76px]')}>
              Điểm
            </th>
          </tr>
        </thead>
        <tbody>
          {grades.map((g, i) => {
            const [col, term] = (g.column ?? '').split(' · ');
            return (
              <tr key={i} className="align-top">
                <td className={cn(cell, 'text-left text-[13px]')}>
                  <span className="font-semibold text-navy-900">{columnName(col)}</span>
                  {term && <span className="block text-[12px] text-muted">{term}</span>}
                </td>
                <td className={cn(cell, 'px-3 text-left')}>
                  <p className="break-words font-medium">{g.title}</p>
                  {g.returnedAt && <p className="text-[12.5px] text-muted">Trả bài {shortDate(g.returnedAt)}</p>}
                  {g.comment && <p className="mt-1 break-words text-[13.5px] text-navy-800">Nhận xét: {g.comment}</p>}
                </td>
                <td className={cn(cell, 'tabular whitespace-nowrap')}>
                  {g.absent && g.score === null ? (
                    <Badge tone="critical">Vắng</Badge>
                  ) : (
                    <span className={cn('font-serif text-[18px] font-semibold', scoreTone(g.score, g.totalPoints))}>
                      {fmtScore(g.score)}
                      {g.totalPoints !== 10 && <span className="text-[12px] text-subtle">/{g.totalPoints}</span>}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** TX2 → "Thường xuyên 2": phụ huynh không quen chữ viết tắt. */
function columnName(c: string) {
  const [, kind, n] = /^(TX|GK|CK)(\d*)$/.exec(c) ?? [];
  if (!kind) return 'Luyện tập';
  return `${{ TX: 'Thường xuyên', GK: 'Giữa kỳ', CK: 'Cuối kỳ' }[kind as 'TX' | 'GK' | 'CK']}${n ? ` ${n}` : ''}`;
}

'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Download, Info, NotebookTabs } from 'lucide-react';
import { toast } from 'sonner';
import type { AssessmentKind } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useClasses } from '@/features/classes/api';
import { downloadFile } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import type { Gradebook, TermAverage } from '@/types/assessment';
import { useGradebook } from './api';
import { errMsg, fmtScore, KindBadge, scoreTone } from './shared-ui';

export function GradebookPage() {
  const classes = useClasses();
  const list = (classes.data?.items ?? []).filter((c) => c.academicYear.isCurrent);
  const [picked, setPicked] = useState<string | null>(null);
  const classId = picked ?? list[0]?.id ?? null;
  const q = useGradebook(classId);
  const gb = q.data;

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link href="/teacher/assignments" className="hover:underline">
            Bài tập và kiểm tra
          </Link>
        }
        title="Sổ điểm lớp"
        description="Điểm mọi bài kiểm tra giấy, bài trực tuyến và bài thực hành, chia theo học kỳ. Trung bình tính theo Thông tư 22."
        actions={
          <>
            <Select aria-label="Chọn lớp" className="w-48" value={classId ?? ''} onChange={(e) => setPicked(e.target.value)}>
              {list.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Button
              variant="secondary"
              disabled={!gb}
              onClick={() => gb && downloadFile(`/assignments/gradebook/export?classId=${gb.class.id}`, `So_diem_${gb.class.name}.xlsx`).catch((e) => toast.error(errMsg(e, 'Không tải được')))}
            >
              <Download aria-hidden className="size-4" /> Xuất Excel
            </Button>
          </>
        }
      />

      <div className="mt-6">
        {classes.isPending && <ListSkeleton rows={6} />}
        {classes.isSuccess && !list.length && <EmptyState icon={<NotebookTabs aria-hidden />} title="Chưa có lớp nào trong năm học hiện tại" />}
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {classId && q.isPending && <ListSkeleton rows={8} />}
        {gb && gb.columns.length === 0 && (
          <EmptyState
            icon={<NotebookTabs aria-hidden />}
            title={`Lớp ${gb.class.name} chưa có bài nào có điểm`}
            description="Tạo bài kiểm tra trên giấy hoặc bài trực tuyến rồi giao cho lớp — cột điểm sẽ xuất hiện ở đây."
          />
        )}
        {gb && gb.columns.length > 0 && <Book key={gb.class.id} gb={gb} />}
      </div>
    </div>
  );
}

const YEAR = 'year';
const KIND_ORDER: AssessmentKind[] = ['TX', 'GK', 'CK', 'OTHER'];
const LEVELS = [
  { label: 'Tốt', min: 8, bar: 'bg-leaf-600' },
  { label: 'Khá', min: 6.5, bar: 'bg-sky-600' },
  { label: 'Đạt', min: 5, bar: 'bg-amber-600' },
  { label: 'Chưa đạt', min: -1, bar: 'bg-coral-600' },
];
const levelOf = (v: number) => LEVELS.find((l) => v >= l.min)!;

function Avg({ a }: { a: TermAverage | undefined }) {
  if (!a || a.value === null) return <>—</>;
  return (
    <span title={a.complete ? 'Theo Thông tư 22' : 'Tạm tính, chưa đủ điểm thường xuyên, giữa kỳ, cuối kỳ'}>
      {fmtScore(a.value)}
      {!a.complete && <span className="text-[11px] text-subtle">*</span>}
    </span>
  );
}

/** Mức kết quả của lớp: chỉ đếm em đã đủ điểm để không xếp loại vội. */
function LevelBar({ values, total }: { values: number[]; total: number }) {
  if (!values.length) return null;
  return (
    <div className="mb-4 rounded-sm border border-ivory-300 bg-white px-4 py-3">
      <div className="flex h-2.5 overflow-hidden rounded-full bg-ivory-200" role="img" aria-label="Tỉ lệ các mức kết quả">
        {LEVELS.map((l) => (
          <div key={l.label} className={l.bar} style={{ width: `${(values.filter((v) => levelOf(v) === l).length / values.length) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
        {LEVELS.map((l) => (
          <li key={l.label} className="inline-flex items-center gap-1.5">
            <span aria-hidden className={cn('size-2.5 rounded-xs', l.bar)} /> {l.label} <b className="tabular">{values.filter((v) => levelOf(v) === l).length}</b>
          </li>
        ))}
        {values.length < total && <li className="text-muted">{total - values.length} em chưa đủ điểm</li>}
      </ul>
    </div>
  );
}

function Book({ gb }: { gb: Gradebook }) {
  const terms = gb.terms ?? [];
  const [tab, setTab] = useState<string | null>(terms.find((t) => t.current)?.id ?? terms[0]?.id ?? null);
  const cols = gb.columns
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => tab === null || c.termId === tab)
    .sort((a, b) => KIND_ORDER.indexOf(a.c.kind) - KIND_ORDER.indexOf(b.c.kind) || (a.c.date ?? '').localeCompare(b.c.date ?? '') || a.i - b.i);
  const groups = KIND_ORDER.map((k) => ({ k, n: cols.filter(({ c }) => c.kind === k).length })).filter((x) => x.n);
  const avgOf = (r: Gradebook['rows'][number]) => (tab ? r.terms?.[tab] : r.average);
  const official = gb.rows.flatMap((r) => (tab === YEAR ? (r.year ?? []) : avgOf(r)?.complete ? (avgOf(r)!.value ?? []) : []));

  return (
    <>
      {terms.length > 0 && (
        <div role="group" aria-label="Học kỳ" className="mb-4 inline-flex rounded-xs border border-ivory-300 bg-white p-0.5">
          {[...terms, ...(terms.length > 1 ? [{ id: YEAR, name: 'Cả năm', current: false }] : [])].map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn('h-9 rounded-xs px-3 text-[13.5px] font-medium sm:px-4', tab === t.id ? 'bg-navy-900 text-ivory-50' : 'text-muted hover:text-ink')}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}
      <LevelBar values={official} total={gb.rows.length} />

      {tab === YEAR ? (
        <div className="overflow-x-auto rounded-sm border border-ivory-300 bg-white">
          <table className="w-full border-collapse text-[14px]">
            <thead>
              <tr className="bg-ivory-100">
                <th scope="col" className="sticky left-0 z-10 min-w-[112px] border-b border-r border-ivory-300 bg-ivory-100 px-3 py-2.5 text-left font-semibold">
                  Học sinh
                </th>
                {terms.map((t) => (
                  <th key={t.id} scope="col" className="border-b border-ivory-300 px-1.5 py-2.5 text-center font-semibold">
                    {t.name}
                  </th>
                ))}
                <th scope="col" className="min-w-[72px] border-b border-l border-ivory-300 bg-sun-100 px-1.5 py-2.5 text-center font-semibold">
                  Cả năm
                </th>
              </tr>
            </thead>
            <tbody>
              {gb.rows.map((r, i) => (
                <tr key={r.studentId} className="hover:bg-ivory-50">
                  <StudentCell r={r} i={i} />
                  {terms.map((t) => (
                    <td key={t.id} className={cn('tabular border-b border-ivory-200 px-2 py-2 text-center font-semibold', scoreTone(r.terms?.[t.id]?.value))}>
                      <Avg a={r.terms?.[t.id]} />
                    </td>
                  ))}
                  <td className={cn('tabular border-b border-l border-ivory-200 bg-sun-100/40 px-2 py-2 text-center font-serif text-[16px] font-bold', scoreTone(r.year))}>
                    {fmtScore(r.year)}
                    {r.year != null && <span className="block font-sans text-[11.5px] font-medium text-muted">{levelOf(r.year).label}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : !cols.length ? (
        <EmptyState icon={<NotebookTabs aria-hidden />} title="Học kỳ này chưa có bài nào có điểm" description="Bài được xếp vào học kỳ theo hạn nộp; không đặt hạn thì theo ngày giao." />
      ) : (
        <div className="overflow-x-auto rounded-sm border border-ivory-300 bg-white">
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="bg-ivory-100">
                <th scope="col" rowSpan={2} className="sticky left-0 z-10 min-w-[150px] border-b border-r border-ivory-300 bg-ivory-100 px-3 py-2 text-left font-semibold sm:min-w-[190px]">
                  Học sinh
                </th>
                {groups.map(({ k, n }) => (
                  <th key={k} scope="colgroup" colSpan={n} className="border-b border-r border-ivory-300 px-2 py-1.5 text-center">
                    <KindBadge kind={k} />
                  </th>
                ))}
                <th scope="col" rowSpan={2} className="min-w-[72px] border-b border-l border-ivory-300 bg-sun-100 px-2 py-2 text-center font-semibold sm:sticky sm:right-0 sm:z-10">
                  ĐTB
                </th>
              </tr>
              <tr className="bg-ivory-100">
                {cols.map(({ c }, n) => (
                  <th
                    key={c.assignmentClassId}
                    scope="col"
                    className={cn('min-w-[92px] max-w-[160px] border-b border-ivory-300 px-2 py-2 text-center align-bottom font-medium', cols[n + 1]?.c.kind !== c.kind && 'border-r')}
                  >
                    <Link
                      href={c.mode === 'PRACTICE' && c.practiceId ? `/teacher/scratch/${c.practiceId}` : `/teacher/assignments/${c.id}`}
                      className="line-clamp-2 text-[12.5px] leading-4 hover:underline"
                      title={c.title}
                    >
                      {c.title}
                    </Link>
                    {c.totalPoints !== 10 && <span className="text-[11px] text-subtle">thang {c.totalPoints}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {gb.rows.map((r, i) => (
                <tr key={r.studentId} className="hover:bg-ivory-50">
                  <StudentCell r={r} i={i} />
                  {cols.map(({ c, i: k }, n) => {
                    const s = r.scores[k];
                    return (
                      <td
                        key={c.assignmentClassId}
                        className={cn('tabular border-b border-ivory-200 px-2 py-2 text-center font-semibold', cols[n + 1]?.c.kind !== c.kind && 'border-r border-r-ivory-300', scoreTone(s.score, c.totalPoints))}
                      >
                        {s.assigned === false && s.score === null ? (
                          <span className="text-[11px] font-normal text-subtle" title="Bài này giao riêng cho một số em, không giao cho em này">
                            không giao
                          </span>
                        ) : s.score !== null ? (
                          <span title={s.published ? 'Đã trả bài' : 'Chưa trả bài'}>
                            {fmtScore(s.score)}
                            {!s.published && <sup className="ml-0.5 text-[9px] text-subtle">•</sup>}
                          </span>
                        ) : s.absent ? (
                          <span className="text-[12px] font-medium text-coral-600">Vắng</span>
                        ) : (
                          <span className="text-subtle">·</span>
                        )}
                      </td>
                    );
                  })}
                  <td className={cn('tabular border-b border-l border-ivory-200 bg-[color-mix(in_srgb,var(--color-sun-100)_40%,white)] px-2 py-2 text-center font-serif text-[15px] font-bold sm:sticky sm:right-0 sm:z-10', scoreTone(avgOf(r)?.value))}>
                    <Avg a={avgOf(r)} />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-ivory-100 text-[12.5px] italic">
                <th scope="row" className="sticky left-0 border-r border-ivory-300 bg-ivory-100 px-3 py-2 text-left font-medium">
                  Trung bình lớp
                </th>
                {cols.map(({ c, i }) => (
                  <td key={c.assignmentClassId} className="tabular px-2 py-2 text-center">
                    {fmtScore(gb.columnAverages[i])}
                  </td>
                ))}
                <td className="border-l border-ivory-300 bg-ivory-100 sm:sticky sm:right-0" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="mt-3 flex items-start gap-1.5 text-[12.5px] text-muted">
        <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        <span>
          {tab === YEAR ? (
            <>Cả năm = (học kỳ I + 2 × học kỳ II) / 3, chỉ hiện khi cả hai học kỳ đã đủ điểm. </>
          ) : (
            <>
              <sup>•</sup> điểm chưa trả cho học sinh. ĐTB = (tổng điểm thường xuyên + 2 × giữa kỳ + 3 × cuối kỳ) / (số bài thường xuyên + 5), điểm quy về thang 10. Bài luyện tập không tính vào ĐTB.{' '}
            </>
          )}
          <b>*</b> là tạm tính khi chưa đủ điểm thường xuyên, giữa kỳ và cuối kỳ.
        </span>
      </p>
    </>
  );
}

function StudentCell({ r, i }: { r: Gradebook['rows'][number]; i: number }) {
  return (
    <th scope="row" className="sticky left-0 z-10 border-b border-r border-ivory-200 bg-white px-3 py-2 text-left font-normal">
      <span className="tabular mr-2 text-[12px] text-subtle">{r.studentNumber ?? i + 1}</span>
      <span className="font-medium">{r.fullName}</span>
    </th>
  );
}

'use client';

import Link from 'next/link';
import { Fragment, useMemo, useState } from 'react';
import { Check, ChevronDown, ExternalLink, Info } from 'lucide-react';
import { Badge, type Tone } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { dateTime, shortDate } from '@/lib/format';
import { KIND_LABEL, useAssessmentReport, type AssessmentReport, type ItemAnalysis } from './api';
import { BackButton, CRITICAL, DescribeGrid, Empty, fmt, HBar, Histogram10, Insights, LEAF, Panel, scoreCellClass, SKY, Stat, STATUS_TEXT, SUN } from './analytics-ui';

const DIFF: Record<NonNullable<ItemAnalysis['difficulty']>, { label: string; tone: Tone }> = {
  TOO_HARD: { label: 'Rất khó', tone: 'critical' },
  HARD: { label: 'Khó', tone: 'warning' },
  GOOD: { label: 'Vừa sức', tone: 'positive' },
  EASY: { label: 'Dễ', tone: 'navy' },
  TOO_EASY: { label: 'Rất dễ', tone: 'neutral' },
};

function discLabel(d: number | null): { label: string; tone: Tone } {
  if (d === null) return { label: '—', tone: 'neutral' };
  if (d < 0) return { label: 'Ngược', tone: 'critical' };
  if (d < 0.2) return { label: 'Kém', tone: 'warning' };
  if (d < 0.3) return { label: 'Tạm', tone: 'neutral' };
  if (d < 0.4) return { label: 'Khá', tone: 'navy' };
  return { label: 'Tốt', tone: 'positive' };
}

const pColor = (p: number | null) => (p === null ? SKY : p < 0.4 ? CRITICAL : p > 0.9 ? SUN : p >= 0.6 ? LEAF : SKY);

export function AssessmentDetail({ classId, assignmentId, onBack, onStudent }: { classId: string; assignmentId: string; onBack: () => void; onStudent: (id: string) => void }) {
  const q = useAssessmentReport(classId, assignmentId);
  if (q.isPending) return <ListSkeleton rows={8} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const r = q.data;
  const a = r.assessment;
  const c = r.counts;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <BackButton onClick={onBack}>Tất cả bài</BackButton>
        <h2 className="min-w-0 break-words font-serif text-lg font-semibold text-navy-900">{a.title}</h2>
        <Badge tone="navy">{KIND_LABEL[a.kind]}</Badge>
        <span className="text-[12.5px] text-muted">
          {a.mode === 'PAPER' ? 'Trên giấy' : a.mode === 'PRACTICE' ? 'Thực hành' : 'Trực tuyến'} · {shortDate(a.date)}
          {a.questionCount > 0 && ` · ${a.questionCount} câu`} · thang {fmt(a.totalPoints)}
        </span>
        <Link href={a.mode === 'PRACTICE' ? '/teacher/scratch' : `/teacher/assignments/${a.id}`} className={buttonClass('ghost', 'sm', 'ml-auto')}>
          Mở bài <ExternalLink aria-hidden className="size-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Điểm TB (thang 10)" value={fmt(r.stats.mean)} note={`trung vị ${fmt(r.stats.median)}`} tone="sun" />
        <Stat label="Có điểm" value={`${c.graded}/${c.students}`} note={`${fmt(r.stats.passRate, '%', 1)} đạt từ 5`} tone="leaf" />
        <Stat label="Chờ chấm" value={c.pending} note="đã nộp, chưa có điểm" tone="grape" />
        <Stat label="Chưa nộp" value={c.missing} note={`${c.late} nộp muộn`} tone="coral" />
        <Stat label="Vắng kiểm tra" value={c.absent} note="chờ kiểm tra bù" tone="navy" />
        <Stat label="Thời gian làm TB" value={r.avgMinutes === null ? '—' : fmt(r.avgMinutes, '', 1)} note={r.avgMinutes === null ? 'không đo (bài giấy)' : `phút${a.timeLimitMinutes ? ` / giới hạn ${a.timeLimitMinutes}` : ''}`} tone="sky" />
      </div>

      <Insights items={r.insights} title="Nhận định về bài" />

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Phổ điểm" aside="thang 10">
          <Histogram10 bins={r.histogram10} />
        </Panel>
        <Panel title="Chỉ số thống kê">
          <DescribeGrid d={r.stats} />
        </Panel>
      </div>

      <ItemsPanel r={r} />

      <Panel title="Xếp hạng & bài làm từng em">
        <Ranking r={r} onStudent={onStudent} />
      </Panel>
    </div>
  );
}

function ItemsPanel({ r }: { r: AssessmentReport }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState<'index' | 'p' | 'd'>('index');
  const items = useMemo(() => {
    const out = [...r.items];
    if (sort === 'p') out.sort((a, b) => (a.p ?? 2) - (b.p ?? 2));
    if (sort === 'd') out.sort((a, b) => (a.d ?? 2) - (b.d ?? 2));
    return out;
  }, [r.items, sort]);
  if (!r.items.length)
    return (
      <Panel title="Phân tích từng câu">
        <Empty>Bài này không có danh sách câu hỏi (chỉ nhập tổng điểm) nên không phân tích được từng câu.</Empty>
      </Panel>
    );
  if (!r.hasItemData)
    return (
      <Panel title="Phân tích từng câu">
        <p className="flex gap-2 rounded-xs bg-sky-100/60 px-3 py-2 text-[13px] text-ink">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-sky-600" />
          {r.assessment.mode === 'PAPER'
            ? 'Bài làm trên giấy chỉ có tổng điểm từng em, nên chưa phân tích được từng câu. Muốn biết câu nào học sinh sai nhiều, hãy giao bài dạng trực tuyến — hệ thống sẽ tự thống kê độ khó, độ phân biệt và phương án học sinh hay chọn sai.'
            : 'Chưa có bài làm trực tuyến nào được chấm. Khi học sinh nộp bài, phân tích từng câu sẽ xuất hiện ở đây.'}
        </p>
      </Panel>
    );
  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  return (
    <Panel
      title="Phân tích từng câu"
      aside={
        <span className="flex items-center gap-1 text-[12px] text-subtle">
          Sắp theo
          {(
            [
              ['index', 'thứ tự'],
              ['p', 'khó nhất'],
              ['d', 'phân loại kém'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setSort(k)} className={cn('rounded-xs px-1.5 py-0.5 hover:bg-ivory-100', sort === k && 'bg-navy-100 font-medium text-navy-800')}>
              {l}
            </button>
          ))}
        </span>
      }
    >
      {r.types.length > 1 && (
        <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {r.types.map((t) => (
            <div key={t.type} className="rounded-xs border border-ivory-300 px-3 py-2">
              <p className="truncate text-[12.5px] text-muted">
                {t.label} <span className="text-subtle">· {t.count} câu</span>
              </p>
              <HBar value={t.p === null ? null : t.p * 100} max={100} color={pColor(t.p)} label={t.p === null ? '—' : `${Math.round(t.p * 100)}%`} />
            </div>
          ))}
        </div>
      )}
      <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <table className="w-full min-w-[860px] text-[13px]">
          <thead>
            <tr className="text-left text-[11.5px] text-subtle">
              <th className="py-2 pr-1.5 font-medium">Câu</th>
              <th className="px-1.5 py-2 font-medium">Nội dung</th>
              <th className="w-[150px] px-1.5 py-2 font-medium">Tỉ lệ điểm đạt</th>
              <th className="px-1.5 py-2 font-medium">Độ khó</th>
              <th className="px-1.5 py-2 text-right font-medium">Phân biệt (D)</th>
              <th className="px-1.5 py-2 text-right font-medium">Đúng</th>
              <th className="px-1.5 py-2 text-right font-medium">1 phần</th>
              <th className="px-1.5 py-2 text-right font-medium">Sai</th>
              <th className="px-1.5 py-2 text-right font-medium">Bỏ trống</th>
              <th className="w-6" />
            </tr>
          </thead>
          <tbody>
            {items.map((i) => {
              const isOpen = open.has(i.id);
              const dl = discLabel(i.d);
              const hasDetail = !!(i.options || i.statements || i.commonWrong.length);
              return (
                <Fragment key={i.id}>
                  <tr className={cn('border-t border-ivory-200', hasDetail && 'cursor-pointer hover:bg-ivory-50', i.p !== null && i.p < 0.4 && 'bg-critical-soft/40')} onClick={() => hasDetail && toggle(i.id)}>
                    <td className="tabular py-2 pr-1.5 align-top font-semibold">{i.index}</td>
                    <td className="max-w-[320px] px-1.5 py-2 align-top">
                      <span className="line-clamp-2 break-words">{i.prompt || '(không có nội dung)'}</span>
                      <span className="text-[11px] text-subtle">
                        {i.typeLabel} · {fmt(i.points)} điểm · {i.responses} bài{i.pending ? ` · ${i.pending} chờ chấm` : ''}
                      </span>
                    </td>
                    <td className="px-1.5 py-2 align-top">
                      <HBar value={i.p === null ? null : i.p * 100} max={100} color={pColor(i.p)} label={i.p === null ? '—' : `${Math.round(i.p * 100)}%`} />
                    </td>
                    <td className="px-1.5 py-2 align-top">{i.difficulty ? <Badge tone={DIFF[i.difficulty].tone}>{DIFF[i.difficulty].label}</Badge> : '—'}</td>
                    <td className="px-1.5 py-2 text-right align-top">
                      <span className="tabular mr-1">{fmt(i.d)}</span>
                      {i.d !== null && <Badge tone={dl.tone}>{dl.label}</Badge>}
                    </td>
                    <td className="tabular px-1.5 py-2 text-right align-top text-leaf-600">{i.correct}</td>
                    <td className="tabular px-1.5 py-2 text-right align-top">{i.partial || '—'}</td>
                    <td className={cn('tabular px-1.5 py-2 text-right align-top', i.wrong > i.correct && 'font-semibold text-critical')}>{i.wrong}</td>
                    <td className="tabular px-1.5 py-2 text-right align-top">{i.blank || '—'}</td>
                    <td className="py-2 align-top text-subtle">{hasDetail && <ChevronDown aria-hidden className={cn('size-4 transition-transform', isOpen && 'rotate-180')} />}</td>
                  </tr>
                  {isOpen && (
                    <tr className="bg-ivory-50">
                      <td />
                      <td colSpan={9} className="px-1.5 pb-3 pt-1">
                        <ItemDetail i={i} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <details className="mt-3 text-[12px] text-muted">
        <summary className="cursor-pointer font-medium text-ink">Cách đọc các chỉ số</summary>
        <ul className="mt-1.5 list-disc space-y-1 pl-5">
          <li>
            <b>Tỉ lệ điểm đạt (độ khó p)</b>: trung bình học sinh đạt bao nhiêu % điểm của câu. Dưới 40% là câu khó — nên giảng lại; trên 90% là câu quá dễ.
          </li>
          <li>
            <b>Độ phân biệt D</b>: chênh lệch tỉ lệ đạt giữa 27% học sinh điểm cao nhất và 27% điểm thấp nhất. D ≥ 0,4 tốt; 0,2–0,4 chấp nhận được; dưới 0,2 câu chưa phân loại được học sinh; D âm (ngược) thường do đáp án sai hoặc câu hỏi gây hiểu nhầm.
          </li>
          <li>Bấm vào một câu để xem số em chọn từng phương án (đáp án đúng có dấu ✓) — phương án sai được chọn nhiều cho thấy hiểu lầm chung cần giải thích.</li>
        </ul>
      </details>
    </Panel>
  );
}

function ItemDetail({ i }: { i: ItemAnalysis }) {
  return (
    <div className="space-y-2">
      {i.options && (
        <ul className="grid gap-1.5 md:grid-cols-2">
          {i.options.map((o) => (
            <li key={o.label} className={cn('grid grid-cols-[22px_minmax(0,1fr)_120px] items-center gap-2 rounded-xs px-2 py-1 text-[12.5px]', o.correct ? 'bg-leaf-100' : 'bg-white')}>
              <span className={cn('flex size-5 items-center justify-center rounded-full text-[11px] font-semibold', o.correct ? 'bg-leaf-600 text-white' : 'bg-ivory-200 text-muted')}>
                {o.correct ? <Check aria-label="Đáp án đúng" className="size-3" /> : o.label}
              </span>
              <span className="truncate" title={o.text}>
                {o.correct ? `${o.label}. ` : ''}
                {o.text}
              </span>
              <HBar value={o.rate} max={100} color={o.correct ? LEAF : o.count > 0 ? CRITICAL : SKY} label={`${o.count} em`} />
            </li>
          ))}
        </ul>
      )}
      {i.statements && (
        <ul className="space-y-1">
          {i.statements.map((s) => (
            <li key={s.label} className="grid grid-cols-[minmax(0,1fr)_150px] items-center gap-3 rounded-xs bg-white px-2 py-1 text-[12.5px]">
              <span className="truncate" title={s.text}>
                <b>{s.label})</b> {s.text} <span className="text-subtle">— đáp án: {s.answer ? 'Đúng' : 'Sai'}</span>
              </span>
              <HBar value={s.rightRate} max={100} color={s.rightRate !== null && s.rightRate < 50 ? CRITICAL : LEAF} label={fmt(s.rightRate, '%', 0)} />
            </li>
          ))}
        </ul>
      )}
      {i.commonWrong.length > 0 && (
        <p className="text-[12.5px]">
          <span className="text-muted">Câu trả lời sai hay gặp: </span>
          {i.commonWrong.map((w, k) => (
            <span key={k} className="mr-1.5 inline-block rounded-xs border border-critical/25 bg-critical-soft px-1.5 py-px text-critical">
              “{w.answer}” × {w.count}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

function Ranking({ r, onStudent }: { r: AssessmentReport; onStudent: (id: string) => void }) {
  const [sort, setSort] = useState<'rank' | 'number'>('rank');
  // Bài trên giấy: thời điểm "nộp" thực ra là lúc nhập điểm → không hiển thị
  const online = r.assessment.mode !== 'PAPER';
  const rows = useMemo(() => {
    const out = [...r.rows];
    if (sort === 'rank') out.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || (a.studentNumber ?? 0) - (b.studentNumber ?? 0));
    return out;
  }, [r.rows, sort]);
  return (
    <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <div className="mb-2 flex gap-1 text-[12px]">
        {(
          [
            ['rank', 'Theo điểm'],
            ['number', 'Theo số thứ tự'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setSort(k)} className={cn('rounded-xs border px-2 py-0.5', sort === k ? 'border-navy-300 bg-navy-100 text-navy-800' : 'border-ivory-300 text-muted hover:bg-ivory-100')}>
            {l}
          </button>
        ))}
      </div>
      <table className="w-full min-w-[720px] text-[13px]">
        <thead>
          <tr className="text-left text-[11.5px] text-subtle">
            <th className="py-2 pr-2 text-right font-medium">Hạng</th>
            <th className="px-2 py-2 font-medium">Học sinh</th>
            <th className="px-2 py-2 text-right font-medium">Điểm</th>
            <th className="px-2 py-2 text-right font-medium">Thang 10</th>
            <th className="px-2 py-2 font-medium">Tình trạng</th>
            {online && <th className="px-2 py-2 text-right font-medium">Thời gian</th>}
            {online && <th className="px-2 py-2 font-medium">Nộp lúc</th>}
            <th className="py-2 pl-2 font-medium">Nhận xét</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.studentId} className="border-t border-ivory-200">
              <td className="tabular py-1.5 pr-2 text-right font-semibold">{x.rank ?? '—'}</td>
              <td className="px-2 py-1.5">
                <button type="button" onClick={() => onStudent(x.studentId)} className="text-left hover:underline">
                  <span className="tabular mr-1 text-[11px] text-subtle">{x.studentNumber ?? ''}</span>
                  {x.fullName}
                </button>
              </td>
              <td className="tabular px-2 py-1.5 text-right">{fmt(x.score)}</td>
              <td className="px-2 py-1.5 text-right">
                {x.score10 !== null ? <span className={cn('tabular inline-block min-w-10 rounded-[3px] px-1.5 text-center font-semibold', scoreCellClass(x.score10))}>{fmt(x.score10)}</span> : '—'}
              </td>
              <td className="px-2 py-1.5">
                {x.status === 'GRADED' ? (
                  x.late ? (
                    <Badge tone="warning">Nộp muộn</Badge>
                  ) : (
                    <span className="text-[12px] text-subtle">Đã chấm{x.attempts > 1 ? ` · ${x.attempts} lượt` : ''}</span>
                  )
                ) : STATUS_TEXT[x.status] ? (
                  <Badge tone={x.status === 'MISSING' ? 'critical' : x.status === 'PENDING' ? 'warning' : 'neutral'}>{STATUS_TEXT[x.status]}</Badge>
                ) : (
                  <span className="text-[12px] text-subtle">Chưa có điểm</span>
                )}
              </td>
              {online && <td className="tabular px-2 py-1.5 text-right">{x.minutes === null ? '—' : `${fmt(x.minutes, '', 1)}′`}</td>}
              {online && <td className="whitespace-nowrap px-2 py-1.5 text-[12px] text-muted">{x.submittedAt ? dateTime(x.submittedAt) : '—'}</td>}
              <td className="max-w-[240px] py-1.5 pl-2 text-[12px] text-muted">
                <span className="line-clamp-2">{x.comment ?? ''}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

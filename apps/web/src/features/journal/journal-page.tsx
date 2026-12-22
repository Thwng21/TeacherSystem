'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ClipboardCheck, Download, Home, NotebookPen, PencilLine, Search, TriangleAlert, UserRoundSearch } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonClass } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { errMsg } from '@/features/assignments/shared-ui';
import { useClasses } from '@/features/classes/api';
import { addDays, classColor, dayMonth, dmy, dowLong, startOfWeek, todayYmd } from '@/features/schedule/week-utils';
import { downloadFile } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useJournal, type JournalLesson, type Rating } from './api';
import { JournalDialog, RATING_INFO } from './journal-editor';

type Span = 'week' | 'month' | 'custom';
type Filter = 'all' | 'missing' | 'done';

const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
const monthEnd = (d: string) => addDays(monthStart(addDays(monthStart(d), 32)), -1);

function LessonRow({ l, onOpen }: { l: JournalLesson; onOpen: () => void }) {
  const j = l.journal;
  const c = classColor(l.class.id);
  return (
    <li className={"rounded-sm border border-ivory-300 bg-white"}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2 p-3 sm:p-4">
        <div className="w-20 shrink-0">
          <p className="font-serif text-[18px] font-semibold leading-6 text-navy-900">Tiết {l.period}</p>
          <p className="tabular text-[12.5px] text-muted">{l.startTime}</p>
        </div>
        <div className="min-w-0 flex-1 basis-56">
          <p className="flex flex-wrap items-center gap-2">
            <span className={cn('rounded-xs px-2 py-0.5 text-[13px] font-semibold', c.bg, c.text)}>{l.class.name}</span>
            <span className="text-[13px] text-muted">{l.subject}</span>
            {l.status === 'MAKEUP' && <span className="rounded-xs bg-amber-100 px-1.5 text-[12px] font-medium text-amber-600">Dạy bù</span>}
            {l.attendance && (
              <span className="inline-flex items-center gap-1 text-[12.5px] text-muted">
                <ClipboardCheck aria-hidden className="size-3.5" /> {l.attendance.present}/{l.attendance.total}
              </span>
            )}
          </p>
          {j ? (
            <div className="mt-1.5 space-y-1 text-[13.5px]">
              <p className="whitespace-pre-line break-words font-medium text-ink">{j.contentTaught}</p>
              {j.observations && <p className="whitespace-pre-line break-words text-muted">{j.observations}</p>}
              {j.issues && (
                <p className="flex gap-1.5 text-warning">
                  <TriangleAlert aria-hidden className="mt-1 size-3.5 shrink-0" /> <span className="min-w-0 whitespace-pre-line break-words">{j.issues}</span>
                </p>
              )}
              {j.homework && (
                <p className="flex gap-1.5 text-muted">
                  <Home aria-hidden className="mt-1 size-3.5 shrink-0" /> <span className="min-w-0 whitespace-pre-line break-words">{j.homework}</span>
                </p>
              )}
              {j.nextSteps && (
                <p className="break-words rounded-xs bg-sun-100 px-2 py-1 text-navy-900">
                  <b>Tiết sau:</b> {j.nextSteps}
                </p>
              )}
              {j.studentNotes.map((n) => (
                <p key={n.studentId} className="flex gap-1.5 text-muted">
                  <UserRoundSearch aria-hidden className="mt-1 size-3.5 shrink-0" />
                  <span className="min-w-0 break-words">
                    <Link href={`/teacher/students/${n.studentId}`} className="font-medium text-navy-700 hover:underline">
                      {n.fullName}
                    </Link>
                    : {n.note}
                  </span>
                </p>
              ))}
            </div>
          ) : (
            <p className="mt-1.5 text-[13.5px] text-muted">{l.topic ?? 'Chưa gắn bài dạy'}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2 max-sm:w-full max-sm:justify-between">
          {j?.rating && (
            <span className={cn('rounded-xs px-2 py-1 text-[13px] font-semibold', RATING_INFO[j.rating].chip)}>
              {j.rating} · {RATING_INFO[j.rating].name}
            </span>
          )}
          {l.past || j ? (
            <Button size="sm" variant={j ? 'secondary' : 'primary'} onClick={onOpen}>
              {j ? <PencilLine aria-hidden className="size-3.5" /> : <NotebookPen aria-hidden className="size-3.5" />}
              {j ? 'Sửa' : 'Ghi nhật ký'}
            </Button>
          ) : (
            <span className="text-[13px] text-subtle">Chưa đến giờ dạy</span>
          )}
        </div>
      </div>
    </li>
  );
}

export function JournalPage() {
  const params = useSearchParams();
  const today = todayYmd();
  const [span, setSpan] = useState<Span>('week');
  const [anchor, setAnchor] = useState(today);
  const [custom, setCustom] = useState({ from: addDays(today, -30), to: today });
  const [classId, setClassId] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(params.get('entry'));
  const [busy, setBusy] = useState(false);
  const classes = useClasses();

  const range =
    span === 'week' ? { from: startOfWeek(anchor), to: addDays(startOfWeek(anchor), 6) } : span === 'month' ? { from: monthStart(anchor), to: monthEnd(anchor) } : custom;
  const q = useJournal(range.from, range.to, classId || undefined);
  const lessons = useMemo(() => q.data?.lessons ?? [], [q.data]);
  const missing = lessons.filter((l) => l.past && !l.journal);

  const days = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = lessons.filter((l) => {
      if (filter === 'missing' && (l.journal || !l.past)) return false;
      if (filter === 'done' && !l.journal) return false;
      if (!term) return true;
      const j = l.journal;
      return [l.topic, l.class.name, j?.contentTaught, j?.observations, j?.issues, j?.homework, j?.nextSteps, ...(j?.studentNotes.map((n) => `${n.fullName} ${n.note}`) ?? [])].some((s) => s?.toLowerCase().includes(term));
    });
    const m = new Map<string, JournalLesson[]>();
    for (const l of list) m.set(l.date, [...(m.get(l.date) ?? []), l]);
    return [...m];
  }, [lessons, filter, search]);

  const step = (n: 1 | -1) => setAnchor(span === 'week' ? addDays(anchor, 7 * n) : n > 0 ? addDays(monthStart(anchor), 32) : addDays(monthStart(anchor), -1));
  // Ghi lần lượt từ tiết cũ nhất còn thiếu
  const nextMissing = [...missing].reverse().find((l) => l.id !== open)?.id;
  const s = q.data?.stats;

  return (
    <div>
      <PageHeader
        eyebrow="Lớp học"
        title="Nhật ký tiết dạy"
        description="Ghi lại nội dung đã dạy, tình hình lớp và việc cần làm ở tiết sau. Các tiết lấy từ thời khóa biểu."
        actions={
          <>
            <Button
              variant="secondary"
              loading={busy}
              disabled={!s?.written}
              onClick={async () => {
                setBusy(true);
                try {
                  await downloadFile(`/journal/export?from=${range.from}&to=${range.to}${classId ? `&classId=${classId}` : ''}`, 'Nhat_ky_tiet_day.xlsx');
                } catch (e) {
                  toast.error(errMsg(e, 'Không xuất được file'));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Download aria-hidden className="size-4" /> Xuất Excel
            </Button>
            {nextMissing && (
              <Button onClick={() => setOpen(nextMissing)}>
                <NotebookPen aria-hidden className="size-4" /> Ghi tiết còn thiếu
              </Button>
            )}
          </>
        }
      />

      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div role="group" aria-label="Khoảng thời gian" className="flex rounded-xs border border-ivory-300 bg-white p-0.5">
          {(
            [
              ['week', 'Tuần'],
              ['month', 'Tháng'],
              ['custom', 'Tùy chọn'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={span === k} onClick={() => setSpan(k)} className={cn('h-9 rounded-xs px-3 text-[13.5px] font-medium', span === k ? 'bg-navy-900 text-ivory-50' : 'text-muted hover:text-ink')}>
              {label}
            </button>
          ))}
        </div>
        {span === 'custom' ? (
          <div className="flex flex-wrap gap-2">
            <Field label="Từ ngày">{(p) => <Input {...p} type="date" className="!w-40" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} />}</Field>
            <Field label="Đến ngày">{(p) => <Input {...p} type="date" className="!w-40" value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} />}</Field>
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <Button variant="secondary" className="px-2" aria-label={span === 'week' ? 'Tuần trước' : 'Tháng trước'} onClick={() => step(-1)}>
              <ChevronLeft aria-hidden className="size-4" />
            </Button>
            <span className="tabular min-w-36 text-center text-[14px] font-semibold text-navy-900">
              {span === 'week' ? `${dayMonth(range.from)} – ${dmy(range.to)}` : `Tháng ${Number(range.from.slice(5, 7))}/${range.from.slice(0, 4)}`}
            </span>
            <Button variant="secondary" className="px-2" aria-label={span === 'week' ? 'Tuần sau' : 'Tháng sau'} onClick={() => step(1)}>
              <ChevronRight aria-hidden className="size-4" />
            </Button>
            {(today < range.from || today > range.to) && (
              <Button variant="ghost" size="sm" onClick={() => setAnchor(today)}>
                Hôm nay
              </Button>
            )}
          </div>
        )}
        <Select aria-label="Lọc theo lớp" className="!w-auto min-w-36" value={classId} onChange={(e) => setClassId(e.target.value)}>
          <option value="">Tất cả lớp</option>
          {(classes.data?.items ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              Lớp {c.name}
            </option>
          ))}
        </Select>
        <div className="relative min-w-44 flex-1 sm:max-w-64">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-3 size-4 text-subtle" />
          <Input aria-label="Tìm trong nhật ký" className="pl-9" placeholder="Tìm trong nhật ký" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {s && (
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-sm border border-ivory-300 bg-white p-3 sm:p-4">
          <div role="group" aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'Tất cả', lessons.length],
                ['missing', 'Chưa ghi', s.missing],
                ['done', 'Đã ghi', s.written],
              ] as const
            ).map(([k, label, n]) => (
              <button
                key={k}
                type="button"
                aria-pressed={filter === k}
                onClick={() => setFilter(k)}
                className={cn(
                  'h-9 rounded-full border px-3.5 text-[13px] font-medium',
                  filter === k ? 'border-navy-900 bg-navy-900 text-ivory-50' : k === 'missing' && n ? 'border-coral-600/40 bg-coral-100 text-coral-600' : 'border-ivory-300 hover:border-navy-300',
                )}
              >
                {label} <span className="tabular">{n}</span>
              </button>
            ))}
          </div>
          <dl className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] sm:ml-auto">
            {(Object.keys(RATING_INFO) as Rating[]).map((r) => (
              <div key={r} className="flex items-center gap-1.5">
                <dt className={cn('rounded-xs px-1.5 font-semibold', RATING_INFO[r].chip)}>{r}</dt>
                <dd className="tabular text-muted">{s.byRating[r]} tiết</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={6} />}
      {q.isSuccess && !lessons.length && (
        <EmptyState
          className="mt-8"
          icon={<NotebookPen aria-hidden />}
          title="Không có tiết dạy nào trong khoảng này"
          description="Nhật ký được ghi theo từng tiết trong thời khóa biểu."
          action={
            <Link href="/teacher/schedule" className={buttonClass('primary', 'sm')}>
              Mở thời khóa biểu
            </Link>
          }
        />
      )}
      {q.isSuccess && lessons.length > 0 && !days.length && (
        <EmptyState className="mt-8" title={filter === 'missing' && !search ? 'Đã ghi đủ nhật ký cho các tiết đã dạy' : 'Không có tiết nào khớp bộ lọc'} />
      )}
      <div className="mt-6 space-y-6">
        {days.map(([date, list]) => (
          <section key={date} aria-label={`${dowLong(date)} ${dmy(date)}`}>
            <h2 className="mb-2 flex items-baseline gap-2">
              <span className="font-serif text-[18px] font-semibold text-navy-900">{dowLong(date)}</span>
              <span className="tabular text-[13px] text-muted">{dmy(date)}</span>
              {date === today && <span className="rounded-full bg-sun-500 px-2 text-[12px] font-semibold text-navy-950">Hôm nay</span>}
            </h2>
            <ul className="space-y-2">
              {[...list].reverse().map((l) => (
                <LessonRow key={l.id} l={l} onOpen={() => setOpen(l.id)} />
              ))}
            </ul>
          </section>
        ))}
      </div>

      <JournalDialog entryId={open} onClose={() => setOpen(null)} onNext={nextMissing ? () => setOpen(nextMissing) : undefined} />
    </div>
  );
}

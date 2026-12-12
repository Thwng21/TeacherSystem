'use client';

import { useState } from 'react';
import { CalendarClock, ChevronLeft, ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { useStudentTimetable } from './api';
import { addDays, dayMonth, dmy, dowLong, startOfWeek, todayYmd, weekDays } from './week-utils';

export function StudentSchedulePage() {
  const today = todayYmd();
  const [monday, setMonday] = useState(() => startOfWeek(today));
  const days = weekDays(monday, 7);
  const q = useStudentTimetable(days[0], days[6]);
  const lessons = q.data?.lessons ?? [];
  const withLessons = days.filter((d) => d === today || lessons.some((l) => l.date.slice(0, 10) === d));

  return (
    <div>
      <PageHeader eyebrow="Học tập" title="Lịch học của em" description="Các tiết học của lớp em theo tuần. Tiết nghỉ được đánh dấu rõ." />
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-sm border border-ivory-300 bg-white">
          <button type="button" onClick={() => setMonday(addDays(monday, -7))} className="grid size-9 place-items-center text-muted hover:text-ink" aria-label="Tuần trước">
            <ChevronLeft aria-hidden className="size-4" />
          </button>
          <button type="button" onClick={() => setMonday(startOfWeek(today))} className="h-9 border-x border-ivory-300 px-3 text-[13px] font-medium hover:bg-ivory-100">
            Tuần này
          </button>
          <button type="button" onClick={() => setMonday(addDays(monday, 7))} className="grid size-9 place-items-center text-muted hover:text-ink" aria-label="Tuần sau">
            <ChevronRight aria-hidden className="size-4" />
          </button>
        </div>
        <div className="font-serif text-[18px] font-semibold text-navy-900">
          {dmy(days[0])} – {dmy(days[6])}
        </div>
      </div>

      {q.isError && <ErrorState className="mt-4" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending ? (
        <Skeleton className="mt-6 h-60" />
      ) : lessons.length === 0 ? (
        <EmptyState className="mt-6" icon={<CalendarClock aria-hidden />} title="Tuần này chưa có tiết học nào trên lịch" description="Lịch sẽ hiện khi thầy/cô xếp thời khóa biểu cho lớp em." />
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {withLessons.map((d) => {
            const ls = lessons.filter((l) => l.date.slice(0, 10) === d);
            return (
              <section key={d} className={cn('rounded-sm border bg-white p-4', d === today ? 'border-sun-500 shadow-paper' : 'border-ivory-300')}>
                <h2 className="flex items-baseline justify-between gap-2">
                  <span className="font-serif text-[17px] font-semibold text-navy-900">{dowLong(d)}</span>
                  <span className="tabular text-[13px] text-subtle">{dayMonth(d)}</span>
                </h2>
                {ls.length === 0 ? (
                  <p className="mt-2 text-[13px] text-muted">Không có tiết.</p>
                ) : (
                  <ol className="mt-2 divide-y divide-ivory-200">
                    {ls.map((l) => (
                      <li key={l.id} className="grid grid-cols-[40px_1fr] gap-3 py-2.5">
                        <span className="tabular font-serif text-[22px] font-semibold leading-7 text-navy-900">{l.period}</span>
                        <div className="min-w-0">
                          <div className={cn('font-medium', l.status === 'CANCELLED' && 'line-through opacity-60')}>
                            {l.subject} · <span className="tabular">{l.startTime}–{l.endTime}</span>
                          </div>
                          <div className="truncate text-[12.5px] text-muted">
                            {l.room ?? `Lớp ${l.class.name}`}
                            {l.teacherName ? ` · ${l.teacherName}` : ''}
                          </div>
                          {l.status === 'CANCELLED' && <Badge tone="critical" className="mt-1">Nghỉ</Badge>}
                          {l.status === 'MAKEUP' && <Badge tone="warning" className="mt-1">Dạy bù</Badge>}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

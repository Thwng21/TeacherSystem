'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, Presentation } from 'lucide-react';
import { buttonClass } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { classColor, dmy, dowLong } from '@/features/schedule/week-utils';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import type { LessonSummary, TeacherDashboard } from '@/types/api';
import { currentLesson } from './lesson-clock';

function Row({ l, label }: { l: LessonSummary; label: string }) {
  const c = classColor(l.class.id);
  return (
    <li className={cn('flex flex-wrap items-center gap-x-4 gap-y-3 rounded-sm border border-l-4 border-ivory-300 bg-white p-4', c.border)}>
      <div className="min-w-0 flex-1 basis-48">
        <p className="tabular text-[13px] text-muted">
          Tiết {l.period} · {l.startTime} – {l.endTime}
          {l.room ? ` · ${l.room}` : ''}
        </p>
        <p className="font-serif text-[20px] font-semibold text-navy-900">Lớp {l.class.name}</p>
        <p className="break-words text-[14px] text-muted">{l.curriculumLesson?.title ?? l.lessonPlan?.title ?? l.subject}</p>
      </div>
      <Link href={`/teacher/lesson/${l.id}`} className={buttonClass('primary')}>
        <Presentation aria-hidden className="size-4" /> {label}
      </Link>
    </li>
  );
}

/** Mở đúng tiết đang dạy; ngoài giờ thì liệt kê các tiết hôm nay. */
export function LessonTodayPage() {
  const router = useRouter();
  const q = useQuery({ queryKey: ['dashboard', 'teacher'], queryFn: () => api<TeacherDashboard>('/dashboard/teacher') });
  const d = q.data;
  const today = (d?.todayLessons ?? []).filter((l) => l.status !== 'CANCELLED' && l.status !== 'RESCHEDULED');
  const now = d ? currentLesson(today.map((l) => ({ ...l, date: d.today })), new Date()) : null;
  const go = now?.id;
  useEffect(() => {
    if (go) router.replace(`/teacher/lesson/${go}`);
  }, [go, router]);
  const next = d?.nextLesson && d.nextLesson.date && d.nextLesson.date.slice(0, 10) !== d.today ? d.nextLesson : null;

  if (go) return <ListSkeleton rows={8} />;
  return (
    <div>
      <PageHeader eyebrow="Lớp học" title="Vào tiết" description="Điểm danh, bài cũ, trò chơi, giáo án và nhật ký của một tiết, trên cùng một trang. Đến giờ dạy, trang tự mở đúng tiết." />
      {q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={4} />}
      {d && today.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-3 font-serif text-[18px] font-semibold text-navy-900">Hôm nay</h2>
          <ul className="space-y-3">
            {today.map((l) => (
              <Row key={l.id} l={l} label="Vào tiết" />
            ))}
          </ul>
        </section>
      )}
      {d && !today.length && (
        <EmptyState
          className="mt-8"
          icon={<CalendarClock aria-hidden />}
          title="Hôm nay không có tiết dạy"
          description="Các tiết lấy từ thời khóa biểu của thầy cô."
          action={
            <Link href="/teacher/schedule" className={buttonClass('secondary', 'sm')}>
              Mở thời khóa biểu
            </Link>
          }
        />
      )}
      {next && (
        <section className="mt-8">
          <h2 className="mb-3 font-serif text-[18px] font-semibold text-navy-900">
            Tiết sắp tới: {dowLong(next.date!.slice(0, 10))} {dmy(next.date!.slice(0, 10))}
          </h2>
          <ul>
            <Row l={next} label="Chuẩn bị trước" />
          </ul>
        </section>
      )}
    </div>
  );
}

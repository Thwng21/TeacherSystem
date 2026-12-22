'use client';

import Link from 'next/link';
import { BookMarked, BookOpenText, ClipboardCheck, Dices, NotebookPen, Presentation } from 'lucide-react';
import { toast } from 'sonner';
import { buttonClass } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { useClassCurriculumLessons } from '@/features/curriculum/api';
import { useLessonPlans } from '@/features/lesson-plans/api';
import type { TimetableLesson } from '@/types/teaching';
import { useUpdateLesson } from './api';

/** Chọn bài dạy và giáo án cho một tiết. */
export function LessonPickers({ lesson }: { lesson: Pick<TimetableLesson, 'id' | 'curriculumLesson' | 'lessonPlan'> & { class: { id: string } } }) {
  const update = useUpdateLesson();
  const curricula = useClassCurriculumLessons(lesson.class.id);
  const plans = useLessonPlans();

  const patch = async (body: { curriculumLessonId?: string | null; lessonPlanId?: string | null }, msg: string) => {
    try {
      await update.mutateAsync({ id: lesson.id, ...body });
      toast.success(msg);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không cập nhật được');
    }
  };

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="mb-1 flex items-center gap-1.5 text-[12.5px] font-medium">
          <BookMarked aria-hidden className="size-3.5 text-teal-600" /> Bài dạy
        </span>
        <Select
          value={lesson.curriculumLesson?.id ?? ''}
          disabled={update.isPending}
          onChange={(e) => patch({ curriculumLessonId: e.target.value || null }, 'Đã gắn bài dạy')}
          className="h-9"
        >
          <option value="">— Chưa gắn bài —</option>
          {(curricula.data ?? []).map((c) =>
            c.units.map((u) => (
              <optgroup key={`${c.id}-${u.title}`} label={`${c.units.length && curricula.data!.length > 1 ? `${c.name} · ` : ''}${u.code ?? u.title}`}>
                {u.lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.taughtPeriods >= l.periods ? '✓ ' : ''}
                    {l.title} ({l.taughtPeriods}/{l.periods} tiết)
                  </option>
                ))}
              </optgroup>
            )),
          )}
        </Select>
        {curricula.data && curricula.data.length === 0 && (
          <span className="mt-1 block text-[12px] text-subtle">
            Lớp chưa có phân phối chương trình.{' '}
            <Link href="/teacher/curriculum" className="text-navy-700 hover:underline">
              Gán ở đây →
            </Link>
          </span>
        )}
      </label>

      <label className="block">
        <span className="mb-1 flex items-center gap-1.5 text-[12.5px] font-medium">
          <BookOpenText aria-hidden className="size-3.5 text-leaf-600" /> Giáo án
        </span>
        <div className="flex gap-2">
          <Select value={lesson.lessonPlan?.id ?? ''} disabled={update.isPending} onChange={(e) => patch({ lessonPlanId: e.target.value || null }, 'Đã gắn giáo án')} className="h-9 min-w-0 flex-1">
            <option value="">— Chưa gắn giáo án —</option>
            {(plans.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                Khối {p.gradeLevel} · {p.title}
              </option>
            ))}
          </Select>
          {lesson.lessonPlan && (
            <Link href={`/teacher/lesson-plans/${lesson.lessonPlan.id}`} className="inline-flex h-9 shrink-0 items-center rounded-sm border border-ivory-300 bg-white px-3 text-[13px] hover:bg-ivory-100">
              Mở
            </Link>
          )}
        </div>
      </label>
    </div>
  );
}

/** Liên kết một tiết dạy với bài trong phân phối chương trình, giáo án và các việc trên lớp. */
export function LessonLinks({ lesson }: { lesson: TimetableLesson }) {
  const date = lesson.date.slice(0, 10);
  return (
    <div className="space-y-3 rounded-sm border border-ivory-200 bg-ivory-50 p-3">
      <Link href={`/teacher/lesson/${lesson.id}`} className={buttonClass('primary', 'md', 'w-full')}>
        <Presentation aria-hidden className="size-4" /> Vào tiết
      </Link>
      <LessonPickers lesson={lesson} />
      <Link
        href={`/teacher/attendance/${lesson.class.id}?date=${date}&entry=${lesson.id}`}
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-navy-700 hover:underline"
      >
        <ClipboardCheck aria-hidden className="size-4 text-leaf-600" /> Điểm danh tiết này
      </Link>
      <Link
        href={`/teacher/oral-check?classId=${lesson.class.id}&date=${date}${lesson.curriculumLesson ? `&lesson=${encodeURIComponent(lesson.curriculumLesson.title)}` : ''}`}
        className="ml-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-coral-600 hover:underline"
      >
        <Dices aria-hidden className="size-4" /> Kiểm tra bài cũ
      </Link>
      <Link href={`/teacher/journal?entry=${lesson.id}`} className="ml-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-sky-600 hover:underline">
        <NotebookPen aria-hidden className="size-4" /> Nhật ký tiết dạy
      </Link>
    </div>
  );
}

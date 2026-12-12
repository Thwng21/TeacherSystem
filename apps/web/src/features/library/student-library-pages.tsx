'use client';

import Link from 'next/link';
import { ArrowLeft, Cpu, Download, ExternalLink, FolderOpen, MessageSquareQuote } from 'lucide-react';
import { toast } from 'sonner';
import { getLibLesson } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { errMsg } from '@/features/assignments/shared-ui';
import { downloadFile } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';
import { useStudentLibItem, useStudentLibrary, type StudentLibAttachment } from './api';
import { gradeTint, LessonContent, lessonLabel, TopicChip } from './lesson-content';
import { fmtSize, ResourceIcon } from './resource-ui';

export function StudentLibraryPage() {
  const q = useStudentLibrary();
  return (
    <div>
      <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-7 text-ivory-50 sm:px-8">
        <div aria-hidden className="absolute -right-8 -top-10 size-40 rounded-full bg-sun-500/25" />
        <p className="relative text-[12px] font-semibold uppercase tracking-[0.14em] text-sun-500">Học liệu</p>
        <h1 className="relative mt-2 font-serif text-[28px] font-semibold leading-9">Tài liệu</h1>
        <p className="relative mt-1.5 max-w-xl text-[14.5px] text-ivory-50/80">Bài học, mô phỏng thuật toán và tài liệu thầy cô giao cho lớp em. Bấm vào để xem và làm nhiệm vụ.</p>
      </section>
      {q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={4} />}
      {q.isSuccess && q.data.length === 0 && <EmptyState className="mt-6" icon={<FolderOpen aria-hidden />} title="Chưa có tài liệu" description="Khi thầy cô giao bài học hoặc tài liệu, chúng sẽ hiện ở đây." />}
      {q.isSuccess && q.data.length > 0 && (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {q.data.map((r) => {
            const lesson = r.lessonKey ? getLibLesson(r.lessonKey) : undefined;
            return (
              <li key={r.id} className="min-w-0">
                <Link href={`/student/library/${r.id}`} className="flex h-full min-w-0 flex-col rounded-sm border border-ivory-300 bg-white p-4 transition-all hover:-translate-y-0.5 hover:shadow-paper">
                  <div className="flex min-w-0 items-start gap-3">
                    {r.type === 'LESSON' && lesson ? <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg font-bold text-white', gradeTint(lesson.grade))}>{lesson.grade}</span> : <ResourceIcon type={r.type} file={r.file} />}
                    <div className="min-w-0">
                      <p className="line-clamp-2 break-words font-serif text-[16.5px] font-semibold leading-6 text-navy-900">{r.type === 'LESSON' && lesson ? lesson.title : r.title}</p>
                      <p className="truncate text-[12.5px] text-muted">
                        {r.type === 'LESSON' && lesson ? lessonLabel(lesson) : r.file ? r.file.name : 'Đường link'} · Lớp {r.className}
                      </p>
                    </div>
                  </div>
                  {r.description && <p className="mt-2 line-clamp-2 text-[13px] text-muted">{r.description}</p>}
                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3 text-[12px]">
                    {lesson && lesson.sims.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-coral-100 px-2 py-0.5 font-semibold text-coral-600">
                        <Cpu aria-hidden className="size-3.5" /> Có mô phỏng
                      </span>
                    )}
                    {lesson && <span className="rounded-full bg-leaf-100 px-2 py-0.5 font-medium text-leaf-600">{lesson.tasks.length} nhiệm vụ</span>}
                    <span className="ml-auto text-subtle">{dateTime(r.sharedAt)}</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function OpenButtons({ base, r }: { base: string; r: StudentLibAttachment }) {
  return (
    <span className="flex shrink-0 gap-1">
      {r.file && (
        <Button size="sm" variant="secondary" onClick={() => void downloadFile(`${base}/${r.id}/file`, r.file!.name).catch((e) => toast.error(errMsg(e, 'Không tải được')))}>
          <Download aria-hidden className="size-4" /> Tải về
        </Button>
      )}
      {r.url && (
        <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-xs border border-ivory-300 bg-white px-2.5 text-[13px] font-medium hover:bg-ivory-100">
          <ExternalLink aria-hidden className="size-4" /> Mở link
        </a>
      )}
    </span>
  );
}

export function StudentLibraryItemPage({ id }: { id: string }) {
  const q = useStudentLibItem(id);
  if (q.isPending) return <ListSkeleton rows={4} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data;
  const lesson = d.type === 'LESSON' && d.lessonKey ? getLibLesson(d.lessonKey) : undefined;

  return (
    <div>
      <Link href="/student/library" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Tài liệu
      </Link>
      <header className="mt-3 flex min-w-0 items-start gap-4 border-b border-ivory-200 pb-5">
        {lesson ? (
          <span className={cn('grid size-14 shrink-0 place-items-center rounded-2xl text-white', gradeTint(lesson.grade))}>
            <span className="text-[11px] leading-3">Lớp</span>
            <span className="font-serif text-[24px] font-bold leading-7">{lesson.grade}</span>
          </span>
        ) : (
          <ResourceIcon type={d.type} file={d.file} className="size-14" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] text-muted">
            {lesson ? `${lessonLabel(lesson)} · ` : ''}Lớp {d.className}
            {d.teacherName ? ` · ${d.teacherName}` : ''} · {dateTime(d.sharedAt)}
          </p>
          <h1 className="mt-0.5 break-words font-serif text-[26px] font-semibold leading-8 text-navy-900">{lesson ? lesson.title : d.title}</h1>
          {lesson && (
            <>
              <div className="mt-1.5">
                <TopicChip topic={lesson.topic} full />
              </div>
              <p className="mt-2 max-w-3xl text-[14.5px] text-muted">{lesson.summary}</p>
            </>
          )}
          {!lesson && (d.file || d.url) && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <OpenButtons base="/student/library" r={d} />
              {d.file && <span className="text-[12.5px] text-subtle">{fmtSize(d.file.size)}</span>}
            </div>
          )}
        </div>
      </header>

      {d.description && (
        <div className="mt-5 flex gap-3 rounded-sm border-l-4 border-sun-500 bg-sun-100 px-4 py-3">
          <MessageSquareQuote aria-hidden className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-amber-600">Lời dặn của thầy cô</p>
            <p className="whitespace-pre-wrap break-words text-[14.5px]">{d.description}</p>
          </div>
        </div>
      )}

      {lesson && (
        <div className="mt-6">
          <LessonContent lesson={lesson} showRelated={false} />
        </div>
      )}

      {d.attachments.length > 0 && (
        <section className="mt-8">
          <SectionRule title="Tài liệu kèm theo" aside={`${d.attachments.length} tài liệu`} />
          <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
            {d.attachments.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <ResourceIcon type={r.type} file={r.file} />
                <div className="min-w-0 flex-1 basis-48">
                  <p className="truncate font-medium text-navy-900">{r.title}</p>
                  {r.description && <p className="line-clamp-2 text-[12.5px] text-muted">{r.description}</p>}
                </div>
                <OpenButtons base="/student/library" r={r} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

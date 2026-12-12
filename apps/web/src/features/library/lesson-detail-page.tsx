'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Cpu, Paperclip, Send } from 'lucide-react';
import { getAlgoSim, getLibLesson, LIB_LESSONS, LIB_LEVELS, LIB_TOPICS } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { SectionRule } from '@/components/ui/page';
import { EmptyState } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { useLibResources } from './api';
import { AlgoSimulator } from './algo-simulator';
import { gradeTint, LessonContent, lessonLabel, TopicChip } from './lesson-content';
import { ResourceForm, ResourceRow } from './resource-ui';
import { ShareDialog } from './share-dialog';

export function LessonDetailPage({ slug }: { slug: string }) {
  const lesson = getLibLesson(slug);
  const res = useLibResources();
  const [sharing, setSharing] = useState(false);
  const [adding, setAdding] = useState(false);
  if (!lesson) return <EmptyState title="Không tìm thấy bài học" description="Bài này không có trong danh mục." action={<Link href="/teacher/library" className="text-sky-600 underline">Về Kho học liệu</Link>} />;

  const shared = res.data?.find((r) => r.type === 'LESSON' && r.lessonKey === slug) ?? null;
  const attachments = (res.data ?? []).filter((r) => r.type !== 'LESSON' && r.lessonKey === slug);
  const sameGrade = LIB_LESSONS.filter((l) => l.grade === lesson.grade);
  const idx = sameGrade.findIndex((l) => l.slug === slug);
  const prev = sameGrade[idx - 1];
  const next = sameGrade[idx + 1];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <Link href={`/teacher/library?lop=${lesson.grade}`} className="inline-flex items-center gap-1 text-muted hover:text-ink">
          <ArrowLeft aria-hidden className="size-4" /> Kho học liệu · Tin học {lesson.grade}
        </Link>
        <span className="ml-auto flex gap-1">
          {prev && (
            <Link href={`/teacher/library/${prev.slug}`} className="inline-flex items-center gap-0.5 rounded-xs px-2 py-1 text-muted hover:bg-ivory-100 hover:text-ink" title={prev.title}>
              <ChevronLeft aria-hidden className="size-4" /> Bài trước
            </Link>
          )}
          {next && (
            <Link href={`/teacher/library/${next.slug}`} className="inline-flex items-center gap-0.5 rounded-xs px-2 py-1 text-muted hover:bg-ivory-100 hover:text-ink" title={next.title}>
              Bài sau <ChevronRight aria-hidden className="size-4" />
            </Link>
          )}
        </span>
      </div>

      <header className="mt-3 flex flex-col gap-4 border-b border-ivory-200 pb-5 md:flex-row md:items-end">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <span className={cn('grid size-14 shrink-0 place-items-center rounded-2xl text-white shadow-sm', gradeTint(lesson.grade))}>
            <span className="text-[11px] leading-3">Lớp</span>
            <span className="font-serif text-[24px] font-bold leading-7">{lesson.grade}</span>
          </span>
          <div className="min-w-0">
            <p className="text-[12.5px] text-muted">
              {LIB_LEVELS.find((x) => x.id === lesson.level)?.name} · {lessonLabel(lesson)} · Học kỳ {lesson.term === 1 ? 'I' : 'II'}
              {lesson.track ? ` · ${lesson.track}` : ''}
            </p>
            <h1 className="mt-0.5 break-words font-serif text-[26px] font-semibold leading-8 text-navy-900">{lesson.title}</h1>
            <div className="mt-1.5">
              <TopicChip topic={lesson.topic} full />
            </div>
            <p className="mt-2 max-w-3xl text-[14.5px] text-muted">{lesson.summary}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-2 md:items-end">
          <Button onClick={() => setSharing(true)}>
            <Send aria-hidden className="size-4" /> Giao cho lớp
          </Button>
          {shared && shared.classes.length > 0 && (
            <p className="flex max-w-xs flex-wrap gap-1 md:justify-end">
              {shared.classes.map((c) => (
                <span key={c.id} className="rounded-full bg-leaf-100 px-2 text-[11.5px] font-medium leading-5 text-leaf-600">
                  {c.name}
                </span>
              ))}
            </p>
          )}
        </div>
      </header>

      <div className="mt-6">
        <LessonContent lesson={lesson} linkBase="/teacher/library" />
      </div>

      <section className="mt-8">
        <SectionRule
          title={
            <span className="inline-flex items-center gap-1.5">
              <Paperclip aria-hidden className="size-4 text-amber-600" /> Tài liệu kèm theo của thầy cô
            </span>
          }
          aside={
            <button type="button" onClick={() => setAdding(!adding)} className="font-medium text-sky-600 hover:underline">
              {adding ? 'Đóng' : '+ Thêm tài liệu'}
            </button>
          }
        />
        <p className="-mt-1 mb-3 text-[12.5px] text-subtle">Phiếu học tập, bài giảng, video… gắn vào bài này. Khi bài được giao cho lớp, học sinh thấy luôn các tài liệu kèm theo.</p>
        {adding && (
          <div className="mb-4 max-w-xl">
            <ResourceForm lessonKey={lesson.slug} grade={lesson.grade} onDone={() => setAdding(false)} />
          </div>
        )}
        {attachments.length > 0 ? (
          <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
            {attachments.map((r) => (
              <ResourceRow key={r.id} r={r} showLesson={false} />
            ))}
          </ul>
        ) : (
          !adding && <p className="text-sm text-muted">Chưa có tài liệu kèm theo.</p>
        )}
      </section>

      <ShareDialog open={sharing} onClose={() => setSharing(false)} title={`${lessonLabel(lesson)}: ${lesson.title}`} grade={lesson.grade} lessonSlug={lesson.slug} resource={shared} />
    </div>
  );
}

/** Mở một mô phỏng độc lập + danh sách bài dạy thuật toán đó. */
export function SimPage({ id }: { id: string }) {
  const sim = getAlgoSim(id);
  if (!sim) return <EmptyState title="Không tìm thấy mô phỏng" action={<Link href="/teacher/library?tab=thuat-toan" className="text-sky-600 underline">Về danh sách thuật toán</Link>} />;
  const where = LIB_LESSONS.filter((l) => l.sims.includes(id));
  return (
    <div>
      <Link href="/teacher/library?tab=thuat-toan" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Kho học liệu · Theo thuật toán
      </Link>
      <h1 className="mt-3 flex items-center gap-2 font-serif text-[26px] font-semibold text-navy-900">
        <Cpu aria-hidden className="size-6 shrink-0 text-coral-600" /> <span className="min-w-0 break-words">{sim.title}</span>
      </h1>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {where.map((l) => (
          <Link key={l.slug} href={`/teacher/library/${l.slug}`} title={LIB_TOPICS[l.topic]} className="inline-flex items-center gap-1.5 rounded-full border border-ivory-300 bg-white py-0.5 pl-0.5 pr-2.5 text-[12.5px] hover:border-navy-300">
            <span className={cn('grid size-5 place-items-center rounded-full text-[11px] font-bold text-white', gradeTint(l.grade))}>{l.grade}</span>
            {l.no ? `Bài ${l.no}` : ''} {l.title}
          </Link>
        ))}
      </div>
      <div className="mt-5">
        <AlgoSimulator key={sim.id} sim={sim} />
      </div>
    </div>
  );
}

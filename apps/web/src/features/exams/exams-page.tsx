'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowRight, Clock3, FilePenLine, ListOrdered, PenLine, Printer, Search, Trophy } from 'lucide-react';
import { blockCount, buildExamQuestions, EXAM_CATEGORIES, EXAM_TEMPLATES, examAiPrompt, examBlueprint, findExamTemplate, type ExamCategory, type ExamTemplate } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useAssignments } from '@/features/assignments/api';
import { MODE_INFO } from '@/features/assignments/assignments-list-page';
import { cn } from '@/lib/cn';
import { relativeTime } from '@/lib/format';
import { CopyPromptButton } from './ai-prompt';
import { CategoryIcon, fmtPts, StructureBar, TINT } from './exam-ui';

type Filter = 'ALL' | ExamCategory;

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();

function TemplateCard({ t }: { t: ExamTemplate }) {
  const tint = TINT[t.tint];
  const parts = examBlueprint(t.blocks, t.sectionTotals);
  const count = t.blocks.reduce((n, b) => n + blockCount(b), 0);
  return (
    <li className="relative min-w-0">
      <CopyPromptButton
        className="absolute right-3 top-3 z-10"
        build={(notes) =>
          examAiPrompt(buildExamQuestions(t.blocks, { restart: t.layout?.restartNumbering, start: t.layout?.startNumber, sectionTotals: t.sectionTotals }), {
            templateName: t.name,
            basis: t.basis,
            examName: t.examName,
            subject: t.subject,
            gradeLabel: t.gradeLabel,
            minutes: t.minutes,
            totalPoints: t.totalPoints,
            notes,
            restart: t.layout?.restartNumbering,
            start: t.layout?.startNumber,
          })
        }
      />
      <Link
        href={`/teacher/exams/new?t=${t.key}`}
        className={cn(
          'group flex h-full min-w-0 flex-col rounded-sm border bg-white p-4 transition-shadow hover:shadow-paper focus-visible:outline-2 focus-visible:outline-navy-700',
          tint.ring,
        )}
      >
        <div className="flex min-w-0 items-start gap-3">
          <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl', tint.soft, tint.text)}>
            <CategoryIcon category={t.category} />
          </span>
          <span className="min-w-0 flex-1 pr-24">
            <span className={cn('inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white', tint.solid)}>{t.badge}</span>
            <span className="mt-1 block break-words font-serif text-[17px] font-semibold leading-6 text-navy-900">{t.name}</span>
          </span>
        </div>
        <p className="mt-2 flex-1 text-[13px] leading-5 text-muted">{t.desc}</p>
        <StructureBar parts={parts} className="mt-3" />
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
          <span className="inline-flex items-center gap-1">
            <ListOrdered aria-hidden className="size-3.5" /> {count} câu
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock3 aria-hidden className="size-3.5" /> {t.minutes} phút
          </span>
          <span className="inline-flex items-center gap-1">
            <Trophy aria-hidden className="size-3.5" /> thang {fmtPts(t.totalPoints)}
          </span>
          <span className={cn('ml-auto inline-flex items-center gap-1 font-semibold', tint.text)}>
            Dùng mẫu <ArrowRight aria-hidden className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </Link>
    </li>
  );
}

function MyExams() {
  const q = useAssignments();
  const items = (q.data ?? []).filter((a) => a.examTemplate);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <ListSkeleton rows={3} />;
  if (!items.length)
    return (
      <EmptyState
        icon={<FilePenLine aria-hidden />}
        title="Chưa có đề nào tạo từ mẫu"
        description="Chọn một mẫu ở trên: hệ thống dựng sẵn khung đề đúng cấu trúc, thầy cô chỉ việc soạn hoặc dán nội dung từng câu."
      />
    );
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {items.map((a) => {
        const t = findExamTemplate(a.examTemplate);
        const m = MODE_INFO[a.mode];
        return (
          <li key={a.id} className="flex min-w-0 flex-col rounded-sm border border-ivory-300 bg-white p-4">
            <div className="flex min-w-0 items-start gap-3">
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', t ? TINT[t.tint].soft : 'bg-ivory-200', t ? TINT[t.tint].text : 'text-muted')}>
                {t ? <CategoryIcon category={t.category} /> : <FilePenLine aria-hidden className="size-5" />}
              </span>
              <span className="min-w-0 flex-1">
                <Link href={`/teacher/assignments/${a.id}?tab=questions`} className="block truncate font-medium text-ink hover:underline">
                  {a.title}
                </Link>
                <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                  {t?.name ?? 'Mẫu đề'} · {m.short} · {a.questionCount} câu · cập nhật {relativeTime(a.updatedAt)}
                </span>
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {a.draftCount > 0 ? <Badge tone="warning">Còn {a.draftCount} câu chưa soạn</Badge> : <Badge tone="positive">Đã soạn đủ câu</Badge>}
              {a.classes.length > 0 && <Badge tone="navy">Đã giao {a.classes.length} lớp</Badge>}
              <span className="ml-auto flex gap-1.5">
                <Link
                  href={`/teacher/assignments/${a.id}?tab=questions`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-ivory-300 px-2.5 text-[13px] font-medium hover:bg-ivory-100"
                >
                  <PenLine aria-hidden className="size-3.5" /> Soạn đề
                </Link>
                <Link
                  href={`/teacher/assignments/${a.id}/print`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-sun-500 px-2.5 text-[13px] font-semibold text-navy-900 hover:brightness-105"
                >
                  <Printer aria-hidden className="size-3.5" /> In đề
                </Link>
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function ExamsPage() {
  const [filter, setFilter] = useState<Filter>('ALL');
  const [search, setSearch] = useState('');
  const list = useMemo(() => {
    const s = norm(search.trim());
    return EXAM_TEMPLATES.filter(
      (t) => (filter === 'ALL' || t.category === filter) && (!s || norm(`${t.name} ${t.badge} ${t.desc} ${(t.subjects ?? []).join(' ')} ${t.subject}`).includes(s)),
    );
  }, [filter, search]);
  const cats = EXAM_CATEGORIES.filter((c) => list.some((t) => t.category === c.key));

  return (
    <div>
      <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-7 text-ivory-50 sm:px-8">
        <div aria-hidden className="absolute -right-8 -top-10 hidden size-48 rounded-full bg-rose-600/25 sm:block" />
        <div aria-hidden className="absolute -bottom-12 right-32 hidden size-28 rounded-full bg-sun-500/20 sm:block" />
        <div className="relative max-w-2xl">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-sun-500">Ngân hàng mẫu đề chuẩn</p>
          <h1 className="mt-2 font-serif text-[28px] font-semibold leading-9 sm:text-[32px]">Tạo đề theo mẫu</h1>
          <p className="mt-2 text-[14.5px] leading-6 text-ivory-50/80">
            Chọn mẫu: thi tốt nghiệp THPT, kiểm tra định kỳ, IELTS, TOEIC, HSK, VSTEP… Hệ thống dựng sẵn khung đề đúng số phần, số câu, điểm và lời dẫn chuẩn. Thầy cô soạn hoặc dán
            nội dung từng phần, rồi in đề – phiếu trả lời – đáp án, hoặc giao làm trực tuyến.
          </p>
          <ol className="mt-4 flex flex-wrap gap-2 text-[12.5px]">
            {['Chọn mẫu', 'Chỉnh số câu, điểm', 'Soạn / dán nội dung', 'In hoặc giao lớp'].map((s, i) => (
              <li key={s} className="inline-flex items-center gap-1.5 rounded-full border border-ivory-50/25 px-2.5 py-1">
                <span className="grid size-5 place-items-center rounded-full bg-sun-500 text-[11px] font-bold text-navy-900">{i + 1}</span> {s}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center">
        <div role="tablist" aria-label="Nhóm mẫu đề" className="flex min-w-0 flex-wrap gap-1.5">
          {(['ALL', ...EXAM_CATEGORIES.map((c) => c.key)] as Filter[]).map((f) => {
            const n = f === 'ALL' ? EXAM_TEMPLATES.length : EXAM_TEMPLATES.filter((t) => t.category === f).length;
            return (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors',
                  filter === f ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 bg-white text-muted hover:text-ink',
                )}
              >
                {f === 'ALL' ? 'Tất cả' : EXAM_CATEGORIES.find((c) => c.key === f)?.label}
                <span className={cn('rounded-full px-1.5 text-[11px]', filter === f ? 'bg-ivory-50/20' : 'bg-ivory-200')}>{n}</span>
              </button>
            );
          })}
        </div>
        <label className="relative md:ml-auto md:w-64">
          <span className="sr-only">Tìm mẫu đề</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm: Toán, IELTS, HSK 3…"
            className="h-10 w-full rounded-sm border border-ivory-300 bg-white pl-9 pr-3 text-sm placeholder:text-subtle focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-100"
          />
        </label>
      </div>

      {list.length === 0 && (
        <EmptyState
          className="mt-6"
          icon={<Search aria-hidden />}
          title="Không tìm thấy mẫu phù hợp"
          description="Thử từ khoá khác, hoặc dùng mẫu “Đề tự thiết kế” để tự dựng cấu trúc."
        />
      )}
      {cats.map((c) => (
        <section key={c.key} aria-labelledby={`cat-${c.key}`} className="mt-8">
          <SectionRule id={`cat-${c.key}`} title={c.label} />
          <p className="-mt-1 mb-3 text-[13px] text-muted">{c.desc}</p>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {list
              .filter((t) => t.category === c.key)
              .map((t) => (
                <TemplateCard key={t.key} t={t} />
              ))}
          </ul>
        </section>
      ))}

      <section aria-labelledby="my-exams" className="mt-10">
        <SectionRule
          id="my-exams"
          title="Đề thầy đã tạo từ mẫu"
          aside={
            <Link href="/teacher/assignments" className="hover:underline">
              Tất cả bài kiểm tra →
            </Link>
          }
        />
        <MyExams />
      </section>
    </div>
  );
}

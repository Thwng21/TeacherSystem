'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Circle, Clock, Download, ExternalLink, MessageSquareQuote, Puzzle, Send, Target, Trophy, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { isScratchPlatform, parseScratchProjectId, PRACTICE_FILE_EXTENSIONS, PRACTICE_MAX_FILE_MB, scratchEmbedUrl } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import { SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { errMsg, fmtScore, scoreTone } from '@/features/assignments/shared-ui';
import { downloadFile } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';
import type { StudentPracticeDetail } from '@/types/assessment';
import { useSaveProgress, useStudentPractice, useStudentPractices, useSubmitPractice } from './api';
import { LevelBadge } from './practice-list-page';

export function StudentPracticeListPage() {
  const q = useStudentPractices();
  return (
    <div>
      <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-7 text-ivory-50 sm:px-8">
        <div aria-hidden className="absolute -right-8 -top-10 size-40 rounded-full bg-coral-600/25" />
        <p className="relative text-[12px] font-semibold uppercase tracking-[0.14em] text-sun-500">Lập trình sáng tạo</p>
        <h1 className="relative mt-2 font-serif text-[28px] font-semibold leading-9">Thực hành</h1>
        <p className="relative mt-1.5 max-w-xl text-[14.5px] text-ivory-50/80">Làm theo từng nhiệm vụ, đánh dấu phần đã xong rồi nộp sản phẩm (file Word, Excel, PowerPoint, Scratch, ảnh… hoặc link) cho thầy cô.</p>
      </section>
      {q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={4} />}
      {q.isSuccess && q.data.length === 0 && <EmptyState className="mt-6" icon={<Puzzle aria-hidden />} title="Chưa có bài thực hành" description="Khi thầy cô giao bài thực hành, bài sẽ hiện ở đây." />}
      {q.isSuccess && q.data.length > 0 && (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {q.data.map((p) => (
            <li key={p.id}>
              <Link href={`/student/scratch/${p.id}`} className="flex h-full flex-col rounded-sm border border-ivory-300 bg-white p-4 transition-all hover:-translate-y-0.5 hover:shadow-paper">
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-coral-100 text-coral-600">
                    <Puzzle aria-hidden className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-serif text-[17px] font-semibold text-navy-900">{p.title}</p>
                    <p className="text-[12.5px] text-muted">
                      {p.platform} · Lớp {p.className}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <LevelBadge level={p.level} />
                  {p.returned ? <Badge tone="positive">Đã trả bài</Badge> : p.submittedAt ? <Badge tone="navy">Đã nộp</Badge> : p.closed ? <Badge tone="critical">Hết hạn</Badge> : null}
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ivory-200">
                  <div className="h-full bg-coral-600" style={{ width: `${p.stepCount ? (p.stepsDone / p.stepCount) * 100 : 0}%` }} />
                </div>
                <p className="mt-1 text-[12px] text-muted">
                  {p.stepsDone}/{p.stepCount} bước
                </p>
                <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-[12.5px]">
                  {p.dueAt ? (
                    <span className="inline-flex items-center gap-1 text-muted">
                      <Clock aria-hidden className="size-3.5" /> {dateTime(p.dueAt)}
                    </span>
                  ) : (
                    <span />
                  )}
                  {p.score !== null && (
                    <span className={cn('inline-flex items-center gap-1 text-[14px] font-semibold', scoreTone(p.score))}>
                      <Trophy aria-hidden className="size-4" /> {fmtScore(p.score)}
                    </span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FileInput({ fileRef, setFile }: { fileRef: React.RefObject<HTMLInputElement | null>; setFile: (f: File | null) => void }) {
  return (
    <input
      ref={fileRef}
      type="file"
      accept={PRACTICE_FILE_EXTENSIONS.join(',')}
      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      className="block w-full text-sm file:mr-3 file:rounded-xs file:border-0 file:bg-navy-900 file:px-3 file:py-2 file:text-ivory-50"
    />
  );
}

function SubmitForm({ d, id }: { d: StudentPracticeDetail; id: string }) {
  const submit = useSubmitPractice(id);
  const [url, setUrl] = useState(d.submission?.projectUrl ?? '');
  const [note, setNote] = useState(d.submission?.note ?? '');
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pid = parseScratchProjectId(url);
  const scratch = isScratchPlatform(d.platform);

  const go = async (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim() && !file && !d.submission?.fileName) return toast.error(scratch ? 'Dán link dự án hoặc chọn file để nộp' : 'Chọn file sản phẩm (hoặc dán link) để nộp');
    if (file && file.size > PRACTICE_MAX_FILE_MB * 1024 * 1024) return toast.error(`File tối đa ${PRACTICE_MAX_FILE_MB} MB`);
    try {
      await submit.mutateAsync({ projectUrl: url.trim(), note: note.trim(), file });
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      toast.success(d.submission ? 'Đã nộp lại bài!' : 'Đã nộp bài! Thầy cô sẽ chấm và trả bài sớm.');
    } catch (err) {
      toast.error(errMsg(err, 'Không nộp được'));
    }
  };

  return (
    <form onSubmit={go} className="space-y-4 rounded-sm border border-ivory-300 bg-white p-4">
      {!scratch && (
        <div>
          <p className="mb-1.5 text-[13px] font-medium">File sản phẩm</p>
          <FileInput fileRef={fileRef} setFile={setFile} />
          <p className="mt-1 text-[12px] text-subtle">
            Word, Excel, PowerPoint, ảnh, PDF, Python, HTML… Tối đa {PRACTICE_MAX_FILE_MB} MB.
            {d.submission?.fileName && !file && ` Đã nộp: ${d.submission.fileName}.`}
          </p>
        </div>
      )}
      <Field
        label={scratch ? 'Link dự án Scratch đã chia sẻ' : 'Link (nếu có)'}
        hint={scratch ? 'Trên Scratch bấm “Chia sẻ”, rồi sao chép địa chỉ trang dự án (dạng scratch.mit.edu/projects/123…).' : 'Ví dụ link Google Docs/Slides/Canva đã bật chia sẻ cho thầy cô.'}
      >
        {(p) => <Input {...p} value={url} placeholder={scratch ? 'https://scratch.mit.edu/projects/…' : 'https://…'} onChange={(e) => setUrl(e.target.value)} />}
      </Field>
      {scratch && url.trim() && !pid && <p className="-mt-2 text-[12px] text-warning">Link này không phải dự án Scratch — thầy cô vẫn mở được, nhưng không chạy thử ngay trong trang.</p>}
      {scratch && <div>
        <p className="mb-1.5 text-[13px] font-medium">Hoặc / kèm file dự án</p>
        <FileInput fileRef={fileRef} setFile={setFile} />
        <p className="mt-1 text-[12px] text-subtle">
          Scratch: Tệp → Lưu về máy tính (.sb3). Tối đa {PRACTICE_MAX_FILE_MB} MB.
          {d.submission?.fileName && !file && ` Đã nộp: ${d.submission.fileName}.`}
        </p>
      </div>}
      <Field label="Lời nhắn cho thầy cô">
        {(p) => <Textarea {...p} rows={2} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="Em đã làm thêm…" />}
      </Field>
      <Button type="submit" loading={submit.isPending}>
        {file ? <Upload aria-hidden className="size-4" /> : <Send aria-hidden className="size-4" />} {d.submission ? 'Nộp lại' : 'Nộp bài'}
      </Button>
    </form>
  );
}

export function StudentPracticePage({ id }: { id: string }) {
  const q = useStudentPractice(id);
  const progress = useSaveProgress(id);
  const [checked, setChecked] = useState<number[] | null>(null);

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <ListSkeleton rows={6} />;
  const d = q.data;
  const done = checked ?? d.checked;
  const s = d.submission;
  const locked = !!s?.returned;
  const canSubmit = !locked && !d.closed;

  const toggle = async (i: number) => {
    const next = done.includes(i) ? done.filter((x) => x !== i) : [...done, i];
    setChecked(next);
    try {
      await progress.mutateAsync(next);
    } catch (e) {
      toast.error(errMsg(e, 'Chưa lưu được tiến độ'));
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/student/scratch" className={buttonClass('ghost', 'sm', '-ml-3 mb-3')}>
        <ArrowLeft aria-hidden className="size-4" /> Bài thực hành
      </Link>
      <header className="rounded-sm border border-ivory-300 bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          <LevelBadge level={d.level} />
          <span className="text-[13px] text-muted">
            {d.platform} · Lớp {d.className}
            {d.dueAt && ` · hạn ${dateTime(d.dueAt)}`}
          </span>
        </div>
        <h1 className="mt-2 break-words font-serif text-[26px] font-semibold leading-8 text-navy-900">{d.title}</h1>
        {d.objectives && (
          <p className="mt-2 flex gap-1.5 text-[14px] text-muted">
            <Target aria-hidden className="mt-0.5 size-4 shrink-0 text-coral-600" /> {d.objectives}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {d.starterUrl && (
            <a href={d.starterUrl} target="_blank" rel="noreferrer" className={buttonClass('primary', 'sm')}>
              <ExternalLink aria-hidden className="size-3.5" /> Mở dự án mẫu
            </a>
          )}
          {isScratchPlatform(d.platform) && (
            <a href="https://scratch.mit.edu/projects/editor/" target="_blank" rel="noreferrer" className={buttonClass('secondary', 'sm')}>
              <ExternalLink aria-hidden className="size-3.5" /> Mở Scratch
            </a>
          )}
        </div>
      </header>

      {s?.returned && (
        <section className="mt-6 rounded-sm border-2 border-positive/30 bg-positive-soft/40 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="font-serif text-[18px] font-semibold text-navy-900">Kết quả của em</p>
            <p className={cn('font-serif text-[34px] font-bold tabular', scoreTone(s.score))}>
              {fmtScore(s.score)}
              <span className="text-[15px] text-subtle">/10</span>
            </p>
          </div>
          <ul className="mt-3 space-y-1.5">
            {d.rubric.map((r, i) => (
              <li key={i} className="flex items-center justify-between gap-3 text-[14px]">
                <span className="min-w-0">{r.criterion}</span>
                <span className="shrink-0 font-semibold tabular">
                  {fmtScore(s.rubricScores?.[i] ?? null)}/{fmtScore(r.points)}
                </span>
              </li>
            ))}
          </ul>
          {s.comment && (
            <p className="mt-3 flex gap-1.5 rounded-xs bg-white/70 px-3 py-2 text-[14px] italic text-navy-800">
              <MessageSquareQuote aria-hidden className="size-4 shrink-0 text-amber-600" /> {s.comment}
            </p>
          )}
        </section>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="min-w-0">
          <SectionRule title="Các bước làm" aside={`${done.length}/${d.steps.length} bước`} />
          <ol className="space-y-2">
            {d.steps.map((st, i) => {
              const on = done.includes(i);
              return (
                <li key={i}>
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => toggle(i)}
                    className={cn('flex w-full gap-3 rounded-sm border p-3 text-left transition-colors', on ? 'border-leaf-600/40 bg-leaf-100/60' : 'border-ivory-300 bg-white hover:border-navy-300')}
                  >
                    {on ? <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-leaf-600" /> : <Circle aria-hidden className="mt-0.5 size-5 shrink-0 text-subtle" />}
                    <span className="min-w-0">
                      <span className={cn('block font-medium', on && 'text-leaf-600')}>
                        {/^(Nhiệm vụ|Bước|Nộp bài)/i.test(st.title) ? st.title : `Bước ${i + 1}: ${st.title}`}
                      </span>
                      {st.instruction && <span className="mt-0.5 block whitespace-pre-wrap text-[13.5px] leading-5 text-muted">{st.instruction}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <SectionRule title="Thầy cô chấm theo" className="mt-6" />
          <ul className="space-y-1 rounded-sm border border-ivory-300 bg-white p-3 text-[13.5px]">
            {d.rubric.map((r, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span className="min-w-0">{r.criterion}</span>
                <span className="shrink-0 text-muted">{fmtScore(r.points)} đ</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="min-w-0 space-y-4">
          <SectionRule title={s ? 'Bài em đã nộp' : 'Nộp bài'} />
          {s && (
            <div className="space-y-2 rounded-sm border border-ivory-300 bg-white p-3 text-[13.5px]">
              <p>
                Nộp lúc {dateTime(s.submittedAt)} {s.isLate && <Badge tone="warning">Trễ</Badge>} {!s.returned && <Badge>{s.graded ? 'Đã chấm, chờ trả bài' : 'Chờ chấm'}</Badge>}
              </p>
              {s.projectId && (
                <div className="overflow-hidden rounded-xs border border-ivory-300 bg-navy-900">
                  <iframe title="Dự án của em" src={scratchEmbedUrl(s.projectId)} className="aspect-[485/402] w-full" allowFullScreen sandbox="allow-scripts allow-same-origin allow-popups" />
                </div>
              )}
              {s.projectUrl && !s.projectId && (
                <a href={s.projectUrl} target="_blank" rel="noreferrer" className="break-all text-sky-600 hover:underline">
                  {s.projectUrl}
                </a>
              )}
              {s.fileName && (
                <Button variant="secondary" size="sm" onClick={() => downloadFile(`/student/practice/${id}/file`, s.fileName!).catch((e) => toast.error(errMsg(e, 'Không tải được')))}>
                  <Download aria-hidden className="size-3.5" /> {s.fileName}
                </Button>
              )}
            </div>
          )}
          {canSubmit ? (
            <SubmitForm d={d} id={id} />
          ) : (
            !locked && <p className="rounded-sm border border-ivory-300 bg-ivory-100 px-4 py-3 text-[14px] text-muted">Bài đã hết hạn nộp.</p>
          )}
        </section>
      </div>
    </div>
  );
}

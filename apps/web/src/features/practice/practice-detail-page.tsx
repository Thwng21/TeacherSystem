'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BookCheck, CalendarClock, Download, ExternalLink, Inbox, PencilLine, Puzzle, Save, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { gradeRubric, scratchEmbedUrl, type RubricCriterion } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { AssignPanel, ClassPills, errMsg, fmtScore, scoreTone, Stat } from '@/features/assignments/shared-ui';
import { downloadFile } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime, relativeTime } from '@/lib/format';
import type { PracticeDetail, PracticeSubmissionRow } from '@/types/assessment';
import { useAssignPractice, useGradePractice, usePractice, usePracticeSubmissions, usePublishPractice, useUnassignPractice, useUpdatePractice } from './api';
import { PracticeForm } from './practice-form';
import { LevelBadge } from './practice-list-page';

type Tab = 'subs' | 'assign' | 'content';

const fmtSize = (b: number | null) => (b === null ? '' : b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`);

function GradeDialog({ practiceId, rubric, row, onClose }: { practiceId: string; rubric: RubricCriterion[]; row: PracticeSubmissionRow | null; onClose: () => void }) {
  const grade = useGradePractice(practiceId);
  const [scores, setScores] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  useEffect(() => {
    if (!row) return;
    setScores(rubric.map((_, i) => (row.rubricScores?.[i] ?? '') === '' ? '' : String(row.rubricScores?.[i]).replace('.', ',')));
    setComment(row.comment ?? '');
  }, [row, rubric]);
  const nums = scores.map((s) => (s.trim() === '' ? null : Number(s.replace(',', '.'))));
  const preview = gradeRubric(rubric, nums);

  const save = async () => {
    if (!row?.submissionId) return;
    const bad = nums.findIndex((n, i) => n === null || !Number.isFinite(n) || n < 0 || n > rubric[i].points);
    if (bad >= 0) return toast.error(`Tiêu chí ${bad + 1}: nhập điểm từ 0 đến ${rubric[bad].points}`);
    try {
      const r = await grade.mutateAsync({ sid: row.submissionId, scores: nums, comment });
      toast.success(`Đã chấm ${row.fullName}: ${fmtScore(r.score)}/10`);
      onClose();
    } catch (e) {
      toast.error(errMsg(e, 'Không lưu được'));
    }
  };

  return (
    <Dialog
      open={!!row}
      onClose={onClose}
      size="xl"
      title={row ? `Bài của ${row.fullName}` : ''}
      description={row ? `Nộp ${dateTime(row.submittedAt)}${row.isLate ? ' · nộp trễ' : ''}${row.resubmits ? ` · đã nộp lại ${row.resubmits} lần` : ''} · hoàn thành ${row.stepsDone} bước` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
          <Button onClick={save} loading={grade.isPending}>
            <Save aria-hidden className="size-4" /> Lưu điểm ({fmtScore(preview.score)}/10)
          </Button>
        </>
      }
    >
      {row && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-3">
            {row.projectId ? (
              <div className="overflow-hidden rounded-sm border border-ivory-300 bg-navy-900">
                <iframe
                  title={`Dự án Scratch của ${row.fullName}`}
                  src={scratchEmbedUrl(row.projectId)}
                  className="aspect-[485/402] w-full"
                  allowFullScreen
                  sandbox="allow-scripts allow-same-origin allow-popups"
                />
              </div>
            ) : (
              <p className="rounded-sm border border-dashed border-ivory-300 bg-ivory-100 px-3 py-6 text-center text-[13px] text-muted">
                {row.projectUrl ? 'Link không phải dự án Scratch — mở link để xem.' : 'Học sinh nộp file, không có link chạy trực tiếp. Tải file rồi mở trong Scratch (Tệp → Tải từ máy tính).'}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {row.projectUrl && (
                <a href={row.projectUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xs border border-ivory-300 bg-white px-3 py-1.5 text-[13px] hover:border-navy-300">
                  <ExternalLink aria-hidden className="size-3.5" /> Mở link dự án
                </a>
              )}
              {row.fileName && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => downloadFile(`/practice/${practiceId}/submissions/${row.submissionId}/file`, row.fileName!).catch((e) => toast.error(errMsg(e, 'Không tải được')))}
                >
                  <Download aria-hidden className="size-3.5" /> {row.fileName} ({fmtSize(row.fileSize)})
                </Button>
              )}
            </div>
            {row.note && <p className="rounded-xs bg-ivory-100 px-3 py-2 text-[13px]">Lời nhắn của học sinh: “{row.note}”</p>}
          </div>
          <div className="min-w-0 space-y-3">
            <ol className="space-y-2">
              {rubric.map((r, i) => (
                <li key={i} className="flex items-start gap-3 rounded-sm border border-ivory-300 bg-white p-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium">{r.criterion}</p>
                    {r.description && <p className="text-[12px] text-muted">{r.description}</p>}
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {[0, r.points / 2, r.points].map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setScores(scores.map((s, j) => (j === i ? String(p).replace('.', ',') : s)))}
                          className="rounded-full border border-ivory-300 px-2 py-0.5 text-[11.5px] hover:border-navy-300"
                        >
                          {fmtScore(p)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="flex shrink-0 items-center gap-1 text-[13px]">
                    <input
                      inputMode="decimal"
                      aria-label={`Điểm tiêu chí ${i + 1}`}
                      value={scores[i] ?? ''}
                      onChange={(e) => setScores(scores.map((s, j) => (j === i ? e.target.value : s)))}
                      className="h-9 w-14 rounded-xs border border-ivory-300 text-center font-semibold tabular"
                    />
                    <span className="text-subtle">/{fmtScore(r.points)}</span>
                  </label>
                </li>
              ))}
            </ol>
            <p className="text-right text-[13px] text-muted">
              Tổng {fmtScore(preview.raw)}/{fmtScore(preview.max)} → <b className={cn('font-serif text-[18px]', scoreTone(preview.score))}>{fmtScore(preview.score)}</b>/10
            </p>
            <div>
              <label htmlFor="pr-cmt" className="mb-1 block text-[13px] font-medium">
                Nhận xét
              </label>
              <Textarea id="pr-cmt" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Điểm mạnh, điều cần cải thiện…" />
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function SubmissionsPanel({ p }: { p: PracticeDetail }) {
  const [picked, setPicked] = useState<string | null>(null);
  const classId = p.classes.some((c) => c.id === picked) ? picked : (p.classes[0]?.id ?? null);
  const q = usePracticeSubmissions(p.id, classId);
  const publish = usePublishPractice(p.id, classId ?? '');
  const [open, setOpen] = useState<PracticeSubmissionRow | null>(null);
  const [confirm, setConfirm] = useState<'publish' | 'unpublish' | null>(null);

  if (!p.classes.length) return <EmptyState icon={<Inbox aria-hidden />} title="Chưa giao cho lớp nào" description="Giao bài ở thẻ “Giao cho lớp” để học sinh bắt đầu thực hành." />;
  const d = q.data;
  return (
    <div className="space-y-6">
      <ClassPills classes={p.classes} value={classId} onChange={setPicked} />
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={6} />}
      {d && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Đã nộp" value={d.summary.submitted} sub={`/${d.summary.total}`} bar={d.summary.total ? (d.summary.submitted / d.summary.total) * 100 : 0} />
            <Stat label="Chờ chấm" value={d.summary.toGrade} tone={d.summary.toGrade ? 'text-warning' : undefined} />
            <Stat label="Đã chấm / đã trả" value={d.summary.graded} sub={` / ${d.summary.published}`} />
            <Stat label="Điểm trung bình" value={fmtScore(d.summary.average)} tone={scoreTone(d.summary.average)} />
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {d.summary.published > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setConfirm('unpublish')}>
                <Undo2 aria-hidden className="size-3.5" /> Thu hồi trả bài
              </Button>
            )}
            <Button size="sm" disabled={!d.summary.graded} onClick={() => setConfirm('publish')}>
              <BookCheck aria-hidden className="size-4" /> Trả bài cho lớp {d.class.name}
            </Button>
          </div>
          <ol className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
            {d.rows.map((r, i) => (
              <li key={r.studentId} className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5', !r.submittedAt && 'bg-ivory-100/50')}>
                <span className="w-6 tabular text-[13px] text-subtle">{r.studentNumber ?? i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{r.fullName}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
                    {r.submittedAt ? `Nộp ${relativeTime(r.submittedAt)}` : r.stepsDone ? `Đang làm · ${r.stepsDone}/${d.exercise.stepCount} bước` : 'Chưa nộp'}
                    {r.isLate && <Badge tone="warning">Trễ</Badge>}
                    {r.projectId && <Badge tone="navy">Scratch</Badge>}
                    {r.fileName && <Badge>File</Badge>}
                    {r.published && <Badge tone="positive">Đã trả</Badge>}
                  </span>
                </span>
                <span className={cn('w-14 text-right font-serif text-[18px] font-semibold tabular', scoreTone(r.score))}>{r.score === null ? '' : fmtScore(r.score)}</span>
                {r.submittedAt && (
                  <Button variant={r.status === 'SUBMITTED' ? 'primary' : 'ghost'} size="sm" onClick={() => setOpen(r)}>
                    <PencilLine aria-hidden className="size-3.5" /> {r.status === 'SUBMITTED' ? 'Chấm' : 'Xem'}
                  </Button>
                )}
              </li>
            ))}
          </ol>
          <GradeDialog practiceId={p.id} rubric={d.exercise.rubric} row={open} onClose={() => setOpen(null)} />
          <ConfirmDialog
            open={!!confirm}
            onClose={() => setConfirm(null)}
            loading={publish.isPending}
            tone={confirm === 'unpublish' ? 'danger' : 'primary'}
            title={confirm === 'unpublish' ? 'Thu hồi điểm?' : `Trả bài lớp ${d.class.name}?`}
            confirmLabel={confirm === 'unpublish' ? 'Thu hồi' : 'Trả bài'}
            description={
              confirm === 'unpublish'
                ? 'Học sinh tạm thời không thấy điểm và nhận xét.'
                : `Học sinh đã được chấm sẽ thấy điểm từng tiêu chí và nhận xét.${d.summary.toGrade ? ` ${d.summary.toGrade} bài chưa chấm sẽ chưa được trả.` : ''}`
            }
            onConfirm={async () => {
              try {
                const r = await publish.mutateAsync(confirm === 'publish');
                toast.success(confirm === 'publish' ? `Đã trả bài cho ${r.published} học sinh` : 'Đã thu hồi');
                setConfirm(null);
              } catch (e) {
                toast.error(errMsg(e, 'Không thực hiện được'));
              }
            }}
          />
        </>
      )}
    </div>
  );
}

export function PracticeDetailPage({ id }: { id: string }) {
  const params = useSearchParams();
  const q = usePractice(id);
  const update = useUpdatePractice(id);
  const assign = useAssignPractice(id);
  const unassign = useUnassignPractice(id);
  const [tab, setTab] = useState<Tab>((params.get('tab') as Tab) || 'subs');

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <ListSkeleton rows={8} />;
  const p = q.data;
  const tabs: { key: Tab; label: string; icon: typeof Inbox }[] = [
    { key: 'subs', label: 'Bài nộp & chấm', icon: Inbox },
    { key: 'assign', label: 'Giao cho lớp', icon: CalendarClock },
    { key: 'content', label: 'Nội dung & rubric', icon: PencilLine },
  ];

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link href="/teacher/scratch" className="hover:underline">
            Phòng thực hành
          </Link>
        }
        title={
          <span className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-navy-100 text-navy-700">
              <Puzzle aria-hidden className="size-5" />
            </span>
            <span className="min-w-0 break-words">{p.title}</span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <LevelBadge level={p.level} />
            <span>
              {p.platform} · {p.steps.length} bước · rubric {p.rubricTotal} điểm
            </span>
            {p.starterUrl && (
              <a href={p.starterUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sky-600 hover:underline">
                Dự án mẫu <ExternalLink aria-hidden className="size-3" />
              </a>
            )}
          </span>
        }
      />
      <div role="tablist" aria-label="Phần" className="mt-5 flex gap-1 overflow-x-auto border-b border-ivory-300">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              '-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-2.5 text-[14px] font-medium transition-colors',
              tab === t.key ? 'border-navy-900 text-navy-900' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            <t.icon aria-hidden className="size-4" /> {t.label}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {tab === 'subs' && <SubmissionsPanel p={p} />}
        {tab === 'assign' && (
          <AssignPanel
            assigned={p.classes}
            defaultAllowLate
            assigning={assign.isPending}
            unassigning={unassign.isPending}
            onAssign={({ classIds, dueAt, allowLate }) => assign.mutateAsync({ classIds, dueAt, allowLate })}
            onUnassign={(cid) => unassign.mutateAsync(cid)}
            emptyHint="Chọn lớp để học sinh thấy bài trong mục “Thực hành”."
            unassignWarning="Bài nộp (cả file) và điểm của lớp này sẽ bị xóa."
            successNote="Học sinh thấy bài trong mục “Thực hành”."
          />
        )}
        {tab === 'content' && (
          <PracticeForm
            key={p.updatedAt}
            initial={{ title: p.title, platform: p.platform, level: p.level, objectives: p.objectives ?? '', steps: p.steps, rubric: p.rubric, starterUrl: p.starterUrl }}
            saving={update.isPending}
            onSubmit={async (v) => {
              try {
                await update.mutateAsync(v);
                toast.success('Đã lưu bài thực hành');
              } catch (e) {
                toast.error(errMsg(e, 'Không lưu được'));
              }
            }}
          />
        )}
      </div>
    </div>
  );
}

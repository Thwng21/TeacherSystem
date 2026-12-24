'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { BookCheck, CalendarClock, ClipboardList, Copy, Layers, ListChecks, Lock, MonitorDot, Printer, ScanLine, Settings2, Unlock } from 'lucide-react';
import { toast } from 'sonner';
import { ASSESSMENT_KIND_LABELS, ASSESSMENT_KINDS, findExamTemplate, type AssessmentKind, type ExamPromptInfo } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { ShareButton } from '@/features/shared-items/share-dialog';
import { cn } from '@/lib/cn';
import type { AssignmentDetail, ResultVisibility } from '@/types/assessment';
import { useAssignClasses, useAssignment, useDuplicateAssignment, useSetAssignmentTargets, useUnassignClass, useUpdateAssignment } from './api';
import { ASG_STATUS, MODE_INFO } from './assignments-list-page';
import { GradingPanel } from './grading';
import { ExamCodesPanel } from './exam-codes-panel';
import { OptionsCard } from './options-card';
import { QuestionEditor } from './question-editor';
import { AssignPanel, errMsg, KindBadge } from './shared-ui';

type Tab = 'grade' | 'questions' | 'codes' | 'assign' | 'settings';

/** Thông tin đề để sinh prompt cho AI: mẫu đề (nếu tạo từ "Tạo đề"), môn, lớp, thời gian, thang điểm, cách đánh số. */
function promptInfoOf(a: AssignmentDetail): ExamPromptInfo {
  const l = a.paperLayout;
  const t = l.examTemplate ? findExamTemplate(l.examTemplate) : undefined;
  const minutes = Number(/\d+/.exec(l.duration)?.[0]) || a.timeLimitMinutes || undefined;
  return {
    templateName: t?.name,
    basis: t?.basis,
    examName: l.examName || a.title,
    subject: l.subject || undefined,
    gradeLabel: l.gradeLabel || undefined,
    minutes,
    totalPoints: a.totalPoints,
    restart: l.restartNumbering,
    start: l.startNumber,
  };
}

const VISIBILITY: { value: ResultVisibility; label: string; hint: string }[] = [
  { value: 'SCORE_ONLY', label: 'Xem điểm ngay, đáp án sau khi trả bài', hint: 'Phù hợp kiểm tra: tránh lộ đáp án cho lớp làm sau.' },
  { value: 'FULL_IMMEDIATE', label: 'Xem điểm và đáp án ngay sau khi nộp', hint: 'Phù hợp bài luyện tập.' },
  { value: 'FULL_AFTER_DUE', label: 'Xem điểm ngay, đáp án sau hạn nộp', hint: '' },
  { value: 'HIDDEN', label: 'Chỉ xem khi thầy trả bài', hint: 'Học sinh không thấy gì cho tới khi thầy bấm “Trả bài”.' },
];

function SettingsForm({ a }: { a: AssignmentDetail }) {
  const update = useUpdateAssignment(a.id);
  const [v, setV] = useState({
    title: a.title,
    description: a.description ?? '',
    assessmentKind: (a.assessmentKind ?? 'TX') as AssessmentKind,
    totalPoints: String(a.totalPoints),
    timeLimitMinutes: a.timeLimitMinutes ? String(a.timeLimitMinutes) : '',
    maxAttempts: String(a.maxAttempts),
    resultVisibility: a.resultVisibility,
    shuffleQuestions: a.shuffleQuestions,
    shuffleOptions: a.shuffleOptions,
  });
  const online = a.mode === 'ONLINE';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!v.title.trim()) return toast.error('Nhập tên bài');
    try {
      const r = await update.mutateAsync({
        title: v.title.trim(),
        description: v.description,
        assessmentKind: v.assessmentKind,
        totalPoints: Number(v.totalPoints) || 10,
        ...(online
          ? {
              timeLimitMinutes: v.timeLimitMinutes ? Number(v.timeLimitMinutes) : null,
              maxAttempts: Number(v.maxAttempts) || 1,
              resultVisibility: v.resultVisibility,
              shuffleQuestions: v.shuffleQuestions,
              shuffleOptions: v.shuffleOptions,
            }
          : {}),
      });
      toast.success(r.regraded ? `Đã lưu và chấm lại ${r.regraded} bài` : 'Đã lưu cài đặt');
    } catch (err) {
      toast.error(errMsg(err, 'Không lưu được'));
    }
  };

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-5">
      <Field label="Tên bài" required>
        {(p) => <Input {...p} value={v.title} maxLength={200} onChange={(e) => setV({ ...v, title: e.target.value })} />}
      </Field>
      <Field label={online ? 'Hướng dẫn làm bài' : 'Ghi chú'} hint={online ? 'Học sinh thấy trước khi bắt đầu.' : 'Ví dụ: nội dung kiểm tra, ngày làm bài.'}>
        {(p) => <Textarea {...p} rows={3} value={v.description} maxLength={2000} onChange={(e) => setV({ ...v, description: e.target.value })} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Loại đánh giá">
          {(p) => (
            <Select {...p} value={v.assessmentKind} onChange={(e) => setV({ ...v, assessmentKind: e.target.value as AssessmentKind })}>
              {ASSESSMENT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {ASSESSMENT_KIND_LABELS[k]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Thang điểm" hint={online ? 'Điểm câu hỏi được quy đổi về thang này.' : undefined}>
          {(p) => <Input {...p} type="number" min={1} max={1000} step="any" value={v.totalPoints} onChange={(e) => setV({ ...v, totalPoints: e.target.value })} />}
        </Field>
      </div>
      {online && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Thời gian làm bài (phút)" hint="Trống = không giới hạn. Hết giờ hệ thống tự nộp.">
              {(p) => <Input {...p} type="number" min={1} max={300} value={v.timeLimitMinutes} onChange={(e) => setV({ ...v, timeLimitMinutes: e.target.value })} />}
            </Field>
            <Field label="Số lần làm tối đa" hint="Điểm ghi sổ là lần cao nhất.">
              {(p) => <Input {...p} type="number" min={1} max={20} value={v.maxAttempts} onChange={(e) => setV({ ...v, maxAttempts: e.target.value })} />}
            </Field>
          </div>
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium">Học sinh xem kết quả</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {VISIBILITY.map((o) => (
                <label
                  key={o.value}
                  className={cn('flex cursor-pointer gap-2 rounded-xs border px-3 py-2 text-[13.5px]', v.resultVisibility === o.value ? 'border-navy-700 bg-navy-100' : 'border-ivory-300 bg-white')}
                >
                  <input type="radio" name="vis" className="mt-0.5 accent-navy-700" checked={v.resultVisibility === o.value} onChange={() => setV({ ...v, resultVisibility: o.value })} />
                  <span>
                    <span className="font-medium">{o.label}</span>
                    {o.hint && <span className="block text-[12px] text-muted">{o.hint}</span>}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" className="size-4 accent-navy-700" checked={v.shuffleQuestions} onChange={(e) => setV({ ...v, shuffleQuestions: e.target.checked })} /> Đảo thứ tự câu hỏi
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="size-4 accent-navy-700" checked={v.shuffleOptions} onChange={(e) => setV({ ...v, shuffleOptions: e.target.checked })} /> Đảo thứ tự phương án
            </label>
          </div>
        </>
      )}
      <Button type="submit" loading={update.isPending}>
        Lưu cài đặt
      </Button>
    </form>
  );
}

export function AssignmentDetailPage({ id }: { id: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const q = useAssignment(id);
  const update = useUpdateAssignment(id);
  const dup = useDuplicateAssignment();
  const assign = useAssignClasses(id);
  const unassign = useUnassignClass(id);
  const setTargets = useSetAssignmentTargets(id);
  const [tab, setTab] = useState<Tab>((params.get('tab') as Tab) || 'grade');

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <ListSkeleton rows={8} />;
  const a = q.data;
  const m = MODE_INFO[a.mode];
  const st = ASG_STATUS[a.status];
  const online = a.mode === 'ONLINE';

  const tabs: { key: Tab; label: string; icon: typeof BookCheck }[] = [
    { key: 'grade', label: online ? 'Bài làm & chấm' : 'Nhập điểm & trả bài', icon: BookCheck },
    { key: 'questions', label: online ? `Câu hỏi (${a.questions.length})` : `Đề kiểm tra (${a.questions.length} câu)`, icon: ListChecks },
    { key: 'codes', label: a.paperLayout.codes.length ? `Mã đề (${a.paperLayout.codes.length})` : 'Mã đề', icon: Layers },
    { key: 'assign', label: 'Giao cho lớp', icon: CalendarClock },
    { key: 'settings', label: 'Cài đặt', icon: Settings2 },
  ];
  const activeTab = tabs.some((t) => t.key === tab) ? tab : 'grade';

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link href="/teacher/assignments" className="hover:underline">
            Bài tập và kiểm tra
          </Link>
        }
        title={
          <span className="flex min-w-0 items-center gap-3">
            <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl text-white', m.bg)}>
              <m.icon aria-hidden className="size-5" />
            </span>
            <span className="min-w-0 break-words">{a.title}</span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <KindBadge kind={a.assessmentKind} />
            <Badge tone={st.tone}>{st.label}</Badge>
            <span>{m.name}</span>
            <span>· thang {a.totalPoints}</span>
            {online && <span>· {a.timeLimitMinutes ? `${a.timeLimitMinutes} phút` : 'không giới hạn giờ'}</span>}
            {online && <span>· {a.maxAttempts} lần làm</span>}
          </span>
        }
        actions={
          <>
            <Link
              href={`/teacher/assignments/${a.id}/print`}
              className="inline-flex h-10 items-center gap-2 rounded-sm bg-sun-500 px-4 text-[14px] font-semibold text-navy-950 shadow-sm transition-colors hover:bg-sun-100"
            >
              <Printer aria-hidden className="size-4" /> In đề
            </Link>
            {online && a.classes.length > 0 && (
              <Link href={`/teacher/assignments/${a.id}/monitor`} className={buttonClass('secondary')}>
                <MonitorDot aria-hidden className="size-4" /> Theo dõi
              </Link>
            )}
            {!online && (
              <>
                {a.questions.length > 0 && (
                  <Link href={`/teacher/assignments/${a.id}/sheet`} className={buttonClass('secondary')}>
                    <ClipboardList aria-hidden className="size-4" /> Phiếu trả lời
                  </Link>
                )}
                <Link href={`/teacher/assignments/${a.id}/scan`} className={buttonClass('primary')}>
                  <ScanLine aria-hidden className="size-4" /> Chấm bằng camera
                </Link>
              </>
            )}
            {a.questions.length > 0 && <ShareButton kind="EXAM" id={a.id} title={a.title} />}
            <Button
              variant="secondary"
              loading={dup.isPending}
              onClick={async () => {
                try {
                  const copy = await dup.mutateAsync(a.id);
                  toast.success('Đã nhân bản');
                  router.push(`/teacher/assignments/${copy.id}?tab=${online ? 'questions' : 'assign'}`);
                } catch (e) {
                  toast.error(errMsg(e, 'Không nhân bản được'));
                }
              }}
            >
              <Copy aria-hidden className="size-4" /> Nhân bản
            </Button>
            {online && a.classes.length > 0 && (
              <Button
                variant={a.status === 'PUBLISHED' ? 'secondary' : 'primary'}
                loading={update.isPending}
                onClick={async () => {
                  try {
                    await update.mutateAsync({ status: a.status === 'PUBLISHED' ? 'CLOSED' : 'PUBLISHED' });
                    toast.success(a.status === 'PUBLISHED' ? 'Đã đóng — học sinh không làm thêm được' : 'Đã mở lại bài');
                  } catch (e) {
                    toast.error(errMsg(e, 'Không cập nhật được'));
                  }
                }}
              >
                {a.status === 'PUBLISHED' ? <Lock aria-hidden className="size-4" /> : <Unlock aria-hidden className="size-4" />}
                {a.status === 'PUBLISHED' ? 'Đóng bài' : 'Mở bài'}
              </Button>
            )}
          </>
        }
      />

      <div role="tablist" aria-label="Phần" className="mt-5 flex gap-1 overflow-x-auto border-b border-ivory-300">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={activeTab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              '-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-2.5 text-[14px] font-medium transition-colors',
              activeTab === t.key ? 'border-navy-900 text-navy-900' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            <t.icon aria-hidden className="size-4" /> {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {activeTab === 'grade' && <GradingPanel a={a} />}
        {activeTab === 'questions' && (
          <QuestionEditor
            key={a.updatedAt}
            initial={a.questions}
            totalPoints={a.totalPoints}
            hasSubmissions={a.submissions > 0}
            saving={update.isPending}
            promptInfo={promptInfoOf(a)}
            draftKey={`exam-questions:${a.id}`}
            version={a.updatedAt}
            onSave={async (questions) => {
              try {
                const r = await update.mutateAsync({ questions });
                toast.success(r.regraded ? `Đã lưu ${questions.length} câu và chấm lại ${r.regraded} bài đã nộp` : `Đã lưu ${questions.length} câu hỏi`);
                return true;
              } catch (e) {
                // Mất mạng / lỗi máy chủ: thay đổi vẫn còn trên trang và trong bản nháp trên máy
                toast.error(errMsg(e, 'Không lưu được'), { description: 'Thay đổi vẫn được giữ tạm trên máy này — có mạng lại thì bấm Lưu câu hỏi.' });
                return false;
              }
            }}
          />
        )}
        {activeTab === 'codes' && <ExamCodesPanel key={a.updatedAt} a={a} />}
        {activeTab === 'assign' && (
          <AssignPanel
            assigned={a.classes}
            withOpenAt={online}
            dueLabel={online ? 'Hạn nộp' : 'Ngày kiểm tra'}
            defaultAllowLate={false}
            assigning={assign.isPending}
            unassigning={unassign.isPending}
            onAssign={(v) => assign.mutateAsync(v)}
            onUnassign={(cid) => unassign.mutateAsync(cid)}
            onSetTargets={(classId, studentIds) => setTargets.mutateAsync({ classId, studentIds })}
            settingTargets={setTargets.isPending}
            emptyHint={online ? 'Chọn lớp ở bên cạnh để học sinh bắt đầu làm bài.' : 'Chọn lớp đã làm bài kiểm tra này để nhập điểm.'}
            unassignWarning="Toàn bộ bài làm và điểm của lớp này cho bài này sẽ bị xóa khỏi sổ điểm."
            successNote={online ? 'Học sinh thấy bài trong mục “Bài tập”.' : 'Chuyển sang thẻ “Nhập điểm & trả bài” để nhập điểm.'}
          />
        )}
        {activeTab === 'settings' && (
          <>
            <SettingsForm key={a.updatedAt} a={a} />
            <OptionsCard id={a.id} online={online} hasClass={a.classes.length > 0} />
          </>
        )}
      </div>
    </div>
  );
}

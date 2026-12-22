'use client';

import Link from 'next/link';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AlarmClock, ArrowLeft, BookCheck, CheckCircle2, Clock, CloudUpload, FileQuestion, Lightbulb, MessageSquareQuote, Play, Send, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { ASSESSMENT_KIND_LABELS, noteStarts, type AnswerSheet, type PublicQuestion, type QuestionAnswer } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';
import { StudentQuestions } from '@/features/questions/student-questions';
import type { StudentAssignmentDetail, StudentAssignmentItem, StudentGradeItem } from '@/types/assessment';
import { useSaveAnswers, useStartAssignment, useStudentAssignment, useStudentAssignments, useStudentGrades, useSubmitAssignment } from './api';
import { enterFullscreen, GuardNotice, leaveFullscreen, NO_GUARD, useExamGuard } from './exam-guard';
import { QuestionPrompt } from './question-image';
import { AnswerInput, AnswerReview, QuestionContext, QuestionHead, QuestionIntro, QuestionNote, questionScore } from './question-view';
import { errMsg, fmtScore, KindBadge, scoreTone } from './shared-ui';

// ───────────────────────── Danh sách bài tập ─────────────────────────

function AssignmentCard({ a }: { a: StudentAssignmentItem }) {
  const left = a.maxAttempts - a.attempts;
  const action = a.inProgress ? 'Làm tiếp' : a.notOpenYet ? 'Chưa mở' : a.closed ? 'Xem kết quả' : a.attempts && left > 0 ? 'Làm lại' : a.attempts ? 'Xem kết quả' : 'Làm bài';
  return (
    <li>
      <Link href={`/student/assignments/${a.id}`} className="group flex h-full flex-col rounded-sm border border-ivory-300 bg-white p-4 transition-all hover:-translate-y-0.5 hover:shadow-paper">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-sky-100 text-sky-600">
            <FileQuestion aria-hidden className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-serif text-[17px] font-semibold text-navy-900">{a.title}</p>
            <p className="text-[12.5px] text-muted">
              Lớp {a.className} · {a.questionCount} câu{a.timeLimitMinutes ? ` · ${a.timeLimitMinutes} phút` : ''}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <KindBadge kind={a.assessmentKind} />
          {a.inProgress && <Badge tone="navy">Đang làm dở</Badge>}
          {a.returned && <Badge tone="positive">Đã trả bài</Badge>}
          {a.notOpenYet && a.openAt && <Badge>Mở lúc {dateTime(a.openAt)}</Badge>}
          {!a.attempts && a.overdue && <Badge tone={a.closed ? 'critical' : 'warning'}>{a.closed ? 'Hết hạn' : 'Quá hạn'}</Badge>}
        </div>
        {a.dueAt && (
          <p className="mt-2 inline-flex items-center gap-1 text-[12.5px] text-muted">
            <Clock aria-hidden className="size-3.5" /> Hạn: {dateTime(a.dueAt)}
          </p>
        )}
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          {a.score !== null ? (
            <span className={cn('inline-flex items-center gap-1 text-[14px] font-semibold', scoreTone(a.score, a.totalPoints))}>
              <Trophy aria-hidden className="size-4" /> {fmtScore(a.score)}/{a.totalPoints}
              {!a.scoreFinal && <span className="text-[11px] font-normal text-subtle">(tạm)</span>}
            </span>
          ) : a.attempts ? (
            <span className="text-[13px] text-muted">Đã nộp</span>
          ) : (
            <span className="text-[13px] font-medium text-coral-600">Chưa làm</span>
          )}
          <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-sky-600">
            {action} <Play aria-hidden className="size-3.5 fill-current" />
          </span>
        </div>
      </Link>
    </li>
  );
}

export function StudentAssignmentsPage() {
  const q = useStudentAssignments();
  const todo = (q.data ?? []).filter((a) => (a.inProgress || (!a.attempts && !a.closed)) && !a.notOpenYet);
  const later = (q.data ?? []).filter((a) => a.notOpenYet);
  const done = (q.data ?? []).filter((a) => !todo.includes(a) && !later.includes(a));
  return (
    <div>
      <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-7 text-ivory-50 sm:px-8">
        <div aria-hidden className="absolute -right-8 -top-10 size-40 rounded-full bg-sky-600/25" />
        <p className="relative text-[12px] font-semibold uppercase tracking-[0.14em] text-sun-500">Học đi đôi với hành</p>
        <h1 className="relative mt-2 font-serif text-[28px] font-semibold leading-9">Bài tập</h1>
        <p className="relative mt-1.5 max-w-xl text-[14.5px] text-ivory-50/80">
          Bài thầy cô giao để làm trên máy. Bài được tự động lưu khi em làm — mất mạng hay lỡ đóng trang vẫn làm tiếp được.
        </p>
        <Link href="/student/grades" className="relative mt-4 inline-flex items-center gap-2 rounded-sm bg-sun-500 px-4 py-2 text-[14px] font-semibold text-navy-900">
          <Trophy aria-hidden className="size-4" /> Xem điểm của em
        </Link>
      </section>
      {q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={4} />}
      {q.isSuccess && q.data.length === 0 && (
        <EmptyState className="mt-6" icon={<FileQuestion aria-hidden />} title="Chưa có bài tập nào" description="Khi thầy cô giao bài làm trực tuyến cho lớp em, bài sẽ hiện ở đây." />
      )}
      {[
        { t: 'Cần làm', list: todo },
        { t: 'Sắp mở', list: later },
        { t: 'Đã làm / đã đóng', list: done },
      ]
        .filter((g) => g.list.length)
        .map((g) => (
          <section key={g.t} className="mt-8">
            <SectionRule title={g.t} aside={`${g.list.length} bài`} />
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {g.list.map((a) => (
                <AssignmentCard key={a.id} a={a} />
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}

// ───────────────────────── Làm bài ─────────────────────────

function useCountdown(deadline: string | null, offsetMs: number) {
  const [now, setNow] = useState(() => Date.now() + offsetMs);
  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => setNow(Date.now() + offsetMs), 1000);
    return () => clearInterval(t);
  }, [deadline, offsetMs]);
  return deadline ? Math.max(0, Math.floor((new Date(deadline).getTime() - now) / 1000)) : null;
}

const answered = (q: PublicQuestion, v: QuestionAnswer | undefined) => {
  if (v === undefined || v === null) return false;
  if (Array.isArray(v)) return q.type === 'TRUE_FALSE' ? (v as (boolean | null)[]).some((x) => x !== null) : (v as unknown[]).some((x) => x !== '' && x !== null);
  if (typeof v === 'string') return v.trim() !== '';
  return true;
};

function Runner({ d, id }: { d: StudentAssignmentDetail; id: string }) {
  const cur = d.current!;
  const save = useSaveAnswers(id);
  const submit = useSubmitAssignment(id);
  const detail = useStudentAssignment(id);
  const [answers, setAnswers] = useState<AnswerSheet>(cur.answers ?? {});
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [dirty, setDirty] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const offset = useMemo(() => new Date(d.serverTime).getTime() - Date.now(), [d.serverTime]);
  const left = useCountdown(cur.deadline, offset);
  const guard = useExamGuard(id, d.options ?? NO_GUARD, offset);
  const firedRef = useRef(false);
  const refs = useRef<Record<string, HTMLElement | null>>({});

  // Tự lưu sau 1,5 giây kể từ lần sửa cuối
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(async () => {
      try {
        const r = await save.mutateAsync(answers);
        setDirty(false);
        setSavedAt(new Date());
        if (r.submitted) {
          toast.info('Đã hết giờ — bài của em đã được nộp tự động');
          void detail.refetch();
        }
      } catch {
        /* thử lại ở lần sửa sau; giữ cờ dirty */
      }
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, dirty]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const doSubmit = async () => {
    try {
      await guard.finish();
      await submit.mutateAsync(answers);
      leaveFullscreen();
      setConfirm(false);
      toast.success('Đã nộp bài!');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      toast.error(errMsg(e, 'Không nộp được, em thử lại nhé'));
      void detail.refetch();
    }
  };

  // Hết giờ → tự nộp
  useEffect(() => {
    if (left === 0 && !firedRef.current) {
      firedRef.current = true;
      toast.warning('Hết giờ làm bài! Hệ thống đang nộp bài của em…');
      void doSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);

  const count = cur.questions.filter((q) => answered(q, answers[q.id])).length;
  const total = cur.questions.length;
  const warn = left !== null && left <= 60;

  return guard.wrap(
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_240px]">
      <div className="min-w-0 space-y-4">
        {cur.questions.map((q, i) => (
          <Fragment key={q.id}>
            <QuestionContext list={cur.questions} index={i} />
            <section
              ref={(el) => {
                refs.current[q.id] = el;
              }}
              className="scroll-mt-24 rounded-sm border border-ivory-300 bg-white p-4 sm:p-5"
            >
              <QuestionNote q={q} at="above" start={noteStarts(cur.questions).has(q.id)} />
              <QuestionIntro text={q.intro} />
              <QuestionHead index={i} type={q.type} points={q.points} />
              <QuestionPrompt q={q} className="text-[15.5px] leading-7" />
              <QuestionNote q={q} at="middle" start={noteStarts(cur.questions).has(q.id)} />
              <AnswerInput
                q={q}
                value={answers[q.id]}
                onChange={(v) => {
                  setAnswers((a) => ({ ...a, [q.id]: v }));
                  setDirty(true);
                }}
                disabled={submit.isPending}
              />
              <QuestionNote q={q} at="below" start={noteStarts(cur.questions).has(q.id)} />
            </section>
          </Fragment>
        ))}
        <Button className="w-full sm:w-auto" onClick={() => setConfirm(true)} loading={submit.isPending}>
          <Send aria-hidden className="size-4" /> Nộp bài
        </Button>
      </div>

      <aside className="order-first lg:order-none">
        <div className="sticky top-4 space-y-3 rounded-sm border border-ivory-300 bg-white p-4">
          {left !== null && (
            <div className={cn('flex items-center gap-2 rounded-xs px-3 py-2', warn ? 'animate-pulse bg-critical-soft text-critical' : 'bg-navy-900 text-ivory-50')}>
              <AlarmClock aria-hidden className="size-5" />
              <span className="font-serif text-[24px] font-bold tabular" role="timer" aria-live={warn ? 'assertive' : 'off'}>
                {String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}
              </span>
            </div>
          )}
          <p className="text-[13px] text-muted">
            Đã trả lời <b className="text-ink">{count}</b>/{total} câu
          </p>
          <div className="grid grid-cols-6 gap-1.5 lg:grid-cols-5">
            {cur.questions.map((q, i) => (
              <button
                key={q.id}
                type="button"
                onClick={() => refs.current[q.id]?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className={cn('h-8 rounded-xs text-[12.5px] font-semibold', answered(q, answers[q.id]) ? 'bg-sky-600 text-white' : 'bg-ivory-200 text-muted hover:bg-ivory-300')}
                aria-label={`Đến câu ${i + 1}`}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <p className="inline-flex items-center gap-1.5 text-[12px] text-subtle">
            <CloudUpload aria-hidden className="size-3.5" />
            {save.isPending ? 'Đang lưu…' : dirty ? 'Chưa lưu' : savedAt ? `Đã lưu lúc ${savedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Bài được lưu tự động'}
          </p>
          <Button size="sm" className="w-full" onClick={() => setConfirm(true)} loading={submit.isPending}>
            <Send aria-hidden className="size-4" /> Nộp bài
          </Button>
        </div>
      </aside>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        loading={submit.isPending}
        title="Nộp bài?"
        confirmLabel="Nộp bài"
        description={count < total ? <span className="text-warning">Em còn {total - count} câu chưa trả lời. Sau khi nộp sẽ không sửa được nữa.</span> : 'Em đã trả lời tất cả các câu. Sau khi nộp sẽ không sửa được nữa.'}
        onConfirm={doSubmit}
      />
    </div>,
  );
}

function Review({ d }: { d: StudentAssignmentDetail }) {
  const r = d.review!;
  return (
    <section className="mt-8">
      <SectionRule title={`Xem lại bài làm (lần ${r.attemptNo})`} />
      <ol className="space-y-4">
        {r.questions.map((q, i) => {
          const it = r.items[q.id];
          const got = questionScore(it);
          return (
            <Fragment key={q.id}>
              <QuestionContext list={r.questions} index={i} tag="li" />
              <li className="rounded-sm border border-ivory-300 bg-white p-4">
                <QuestionNote q={q} at="above" start={noteStarts(r.questions).has(q.id)} />
                <QuestionIntro text={q.intro} />
                <QuestionHead
                  index={i}
                  type={q.type}
                  points={q.points}
                  extra={
                    <span className={cn('tabular text-[13px] font-semibold', got === null ? 'text-warning' : got >= q.points ? 'text-positive' : got > 0 ? 'text-warning' : 'text-critical')}>
                      {got === null ? 'Chờ chấm' : `${fmtScore(got)}/${fmtScore(q.points)} điểm`}
                    </span>
                  }
                />
                <QuestionPrompt q={q} className="mb-2 text-[15px]" />
                <QuestionNote q={q} at="middle" start={noteStarts(r.questions).has(q.id)} />
                <AnswerReview q={q} answer={r.answers[q.id]} grade={it} />
                {q.explain && (
                  <p className="mt-2 flex gap-1.5 rounded-xs bg-sun-100 px-3 py-2 text-[13px] text-navy-800">
                    <Lightbulb aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-600" /> {q.explain}
                  </p>
                )}
                <QuestionNote q={q} at="below" start={noteStarts(r.questions).has(q.id)} />
              </li>
            </Fragment>
          );
        })}
      </ol>
    </section>
  );
}

export function StudentTakePage({ id }: { id: string }) {
  const q = useStudentAssignment(id);
  const start = useStartAssignment(id);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <ListSkeleton rows={6} />;
  const d = q.data;
  const left = d.maxAttempts - d.attempts.length;
  const reason = d.notOpenYet ? `Bài mở lúc ${dateTime(d.openAt)}.` : d.closed ? 'Bài đã đóng hoặc đã hết hạn nộp.' : left <= 0 ? `Em đã làm đủ ${d.maxAttempts} lần.` : null;

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/student/assignments" className={buttonClass('ghost', 'sm', '-ml-3 mb-3')}>
        <ArrowLeft aria-hidden className="size-4" /> Danh sách bài tập
      </Link>
      <header className="mb-6 rounded-sm border border-ivory-300 bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          <KindBadge kind={d.assessmentKind} />
          <span className="text-[13px] text-muted">Lớp {d.className}</span>
        </div>
        <h1 className="mt-2 break-words font-serif text-[26px] font-semibold leading-8 text-navy-900">{d.title}</h1>
        <p className="mt-1 text-[13.5px] text-muted">
          {d.questionCount} câu · thang {d.totalPoints} · {d.timeLimitMinutes ? `${d.timeLimitMinutes} phút` : 'không giới hạn thời gian'} · tối đa {d.maxAttempts} lần
          {d.dueAt && ` · hạn ${dateTime(d.dueAt)}`}
        </p>
        {d.description && <p className="mt-3 whitespace-pre-wrap rounded-xs bg-ivory-100 px-3 py-2 text-[14px]">{d.description}</p>}
      </header>

      {d.current ? (
        <Runner key={d.current.submissionId} d={d} id={id} />
      ) : (
        <>
          {d.attempts.length > 0 && (
            <section className="mb-6">
              <SectionRule title="Kết quả của em" />
              <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
                {d.attempts.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <span className="font-medium">Lần {a.attemptNo}</span>
                    <span className="text-[12.5px] text-muted">{dateTime(a.submittedAt)}</span>
                    {a.isLate && <Badge tone="warning">Nộp trễ</Badge>}
                    {a.published && <Badge tone="positive">Đã trả bài</Badge>}
                    <span className="ml-auto text-right">
                      {a.score !== null ? (
                        <span className={cn('tabular font-serif text-[22px] font-bold', scoreTone(a.score, d.totalPoints))}>
                          {fmtScore(a.score)}
                          <span className="text-[14px] text-subtle">/{d.totalPoints}</span>
                        </span>
                      ) : a.provisional !== null ? (
                        <span className="text-[13px] text-warning">Phần trắc nghiệm: {fmtScore(a.provisional)} — chờ chấm tự luận</span>
                      ) : (
                        <span className="text-[13px] text-muted">Đã nộp — chờ thầy cô trả bài</span>
                      )}
                    </span>
                    {a.comment && (
                      <p className="flex w-full gap-1.5 text-[13px] italic text-navy-800">
                        <MessageSquareQuote aria-hidden className="size-4 shrink-0 text-amber-600" /> {a.comment}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {reason ? (
            <p className="rounded-sm border border-ivory-300 bg-ivory-100 px-4 py-3 text-[14px] text-muted">{reason}</p>
          ) : (
            <div className="rounded-sm border-2 border-dashed border-sky-600/40 bg-sky-100/50 p-5 text-center">
              <GuardNotice opt={d.options ?? NO_GUARD} />
              <p className="text-[14px] text-navy-800">
                {d.timeLimitMinutes ? (
                  <>
                    Khi bấm bắt đầu, đồng hồ <b>{d.timeLimitMinutes} phút</b> sẽ chạy. Hết giờ bài được nộp tự động.
                  </>
                ) : (
                  'Bài không giới hạn thời gian. Em có thể làm dở và quay lại sau.'
                )}
              </p>
              <Button
                className="mt-3"
                loading={start.isPending}
                onClick={async () => {
                  // Trình duyệt chỉ cho mở toàn màn hình ngay trong lúc bấm
                  if (d.options?.requireFull) void enterFullscreen();
                  try {
                    await start.mutateAsync();
                  } catch (e) {
                    leaveFullscreen();
                    toast.error(errMsg(e, 'Không bắt đầu được'));
                  }
                }}
              >
                <Play aria-hidden className="size-4 fill-current" /> {d.attempts.length ? `Làm lại (còn ${left} lần)` : 'Bắt đầu làm bài'}
              </Button>
            </div>
          )}
          {d.review && <Review d={d} />}
          {!d.review && d.attempts.length > 0 && (
            <p className="mt-6 flex items-center gap-2 text-[13px] text-muted">
              <CheckCircle2 aria-hidden className="size-4 text-positive" /> Đáp án chi tiết sẽ hiện khi thầy cô trả bài.
            </p>
          )}
        </>
      )}
      {!(d.current && d.timeLimitMinutes) && <StudentQuestions id={id} />}
    </div>
  );
}

// ───────────────────────── Điểm của em ─────────────────────────

const MODE_LABEL: Record<StudentGradeItem['mode'], string> = { PAPER: 'Bài trên giấy', ONLINE: 'Bài trực tuyến', PRACTICE: 'Thực hành' };

export function StudentGradesPage() {
  const q = useStudentGrades();
  const [cls, setCls] = useState<string>('ALL');
  const items = q.data ?? [];
  const classes = [...new Map(items.map((i) => [i.classId, i.className])).entries()];
  const shown = items.filter((i) => cls === 'ALL' || i.classId === cls);
  const finals = shown.filter((i) => i.final && i.score !== null);
  const avg = finals.length ? finals.reduce((t, i) => t + ((i.score as number) / i.totalPoints) * 10, 0) / finals.length : null;

  return (
    <div>
      <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-7 text-ivory-50 sm:px-8">
        <div aria-hidden className="absolute -right-8 -top-10 size-40 rounded-full bg-sun-500/20" />
        <p className="relative text-[12px] font-semibold uppercase tracking-[0.14em] text-sun-500">Kết quả học tập</p>
        <h1 className="relative mt-2 font-serif text-[28px] font-semibold leading-9">Điểm của em</h1>
        <p className="relative mt-1.5 max-w-xl text-[14.5px] text-ivory-50/80">Điểm các bài kiểm tra, bài tập và bài thực hành sau khi thầy cô trả bài, kèm lời nhận xét.</p>
        {avg !== null && (
          <p className="relative mt-4 inline-flex items-baseline gap-2 rounded-sm bg-ivory-50/10 px-4 py-2">
            <span className="text-[13px] text-ivory-50/80">Trung bình các bài đã trả (thang 10)</span>
            <span className="font-serif text-[26px] font-bold text-sun-500">{fmtScore(Math.round(avg * 10) / 10)}</span>
          </p>
        )}
      </section>

      {classes.length > 1 && (
        <div className="mt-6 flex flex-wrap gap-1.5">
          {[['ALL', 'Tất cả'] as [string, string], ...classes].map(([id, name]) => (
            <button
              key={id}
              onClick={() => setCls(id)}
              className={cn('h-9 rounded-full border px-4 text-[13px] font-medium', cls === id ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 bg-white')}
            >
              {id === 'ALL' ? name : `Lớp ${name}`}
            </button>
          ))}
        </div>
      )}

      {q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={5} />}
      {q.isSuccess && items.length === 0 && (
        <EmptyState className="mt-6" icon={<BookCheck aria-hidden />} title="Chưa có điểm nào" description="Khi thầy cô chấm xong và trả bài, điểm sẽ hiện ở đây." />
      )}
      {shown.length > 0 && (
        <ul className="mt-6 grid gap-3 md:grid-cols-2">
          {shown.map((g) => {
            const href = g.mode === 'ONLINE' ? `/student/assignments/${g.assignmentId}` : g.mode === 'PRACTICE' && g.practiceId ? `/student/scratch/${g.practiceId}` : null;
            const body = (
              <>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium text-ink">{g.title}</p>
                    <p className="mt-0.5 text-[12.5px] text-muted">
                      {MODE_LABEL[g.mode]} · Lớp {g.className}
                      {g.teacher ? ` · ${g.teacher}` : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <KindBadge kind={g.kind} />
                      {g.final ? <Badge tone="positive">Đã trả bài {g.returnedAt ? dateTime(g.returnedAt).split(' ').pop() : ''}</Badge> : g.waiting ? <Badge>Chờ trả bài</Badge> : <Badge tone="warning">Điểm tạm</Badge>}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    {g.absent && g.score === null ? (
                      <span className="text-[14px] font-semibold text-coral-600">Vắng</span>
                    ) : g.score !== null ? (
                      <span className={cn('tabular font-serif text-[30px] font-bold leading-none', scoreTone(g.score, g.totalPoints))}>
                        {fmtScore(g.score)}
                        <span className="text-[14px] font-medium text-subtle">/{g.totalPoints}</span>
                      </span>
                    ) : (
                      <span className="text-[13px] text-muted">—</span>
                    )}
                  </div>
                </div>
                {g.comment && (
                  <p className="mt-3 flex gap-1.5 rounded-xs bg-sun-100 px-3 py-2 text-[13px] italic text-navy-800">
                    <MessageSquareQuote aria-hidden className="size-4 shrink-0 text-amber-600" /> {g.comment}
                  </p>
                )}
              </>
            );
            return (
              <li key={`${g.assignmentId}-${g.classId}`}>
                {href ? (
                  <Link href={href} className="block h-full rounded-sm border border-ivory-300 bg-white p-4 transition-shadow hover:shadow-paper">
                    {body}
                  </Link>
                ) : (
                  <div className="h-full rounded-sm border border-ivory-300 bg-white p-4">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {q.isSuccess && items.length > 0 && (
        <p className="mt-4 text-[12px] text-subtle">
          Loại đánh giá: {Object.values(ASSESSMENT_KIND_LABELS).join(' · ')}. Nếu thấy điểm chưa đúng, em hãy báo lại thầy cô.
        </p>
      )}
    </div>
  );
}

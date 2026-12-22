'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowUpDown, BookOpenText, Check, CircleCheckBig, Clock, Dices, Gamepad2, History, ListTodo, NotebookPen, Radio, Users, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { arrangeSeats, CONDUCT_PRESETS, defaultSeating, GAME_TEMPLATE_INFO, isLiveTemplate } from '@teacheros/shared';
import { Button, buttonClass } from '@/components/ui/button';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useGivePoints } from '@/features/conduct/conduct-page';
import { useGames } from '@/features/games/api';
import { LiveLaunchDialog } from '@/features/games/live-ui';
import { COLOR, TEMPLATE_ICON } from '@/features/games/templates';
import { useJournalEntry, useLessonBoard, type JournalDetail, type LessonBoard } from '@/features/journal/api';
import { JournalDialog } from '@/features/journal/journal-editor';
import { PHASES, useLessonPlan, type LessonPlanDetail } from '@/features/lesson-plans/api';
import { LessonPickers } from '@/features/schedule/lesson-links';
import { dayMonth, dmy, dowLong, todayYmd, ymdOf } from '@/features/schedule/week-utils';
import { useSeating, type SeatingStudent } from '@/features/seating/api';
import { AttendanceMode, PointsMode } from '@/features/seating/seat-modes';
import { cn } from '@/lib/cn';
import type { GameListItem } from '@/types/teaching';
import { useHelp } from './classroom-api';
import { GroupMode } from './group-mode';
import { HelpPanel } from './help-panel';
import { helpLive, lessonClock, remainingSteps } from './lesson-clock';

/** Danh sách nhỏ nhớ trên máy (các hoạt động đã dạy xong). */
function useTicks(key: string) {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      setIds(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
    } catch {
      setIds([]);
    }
  }, [key]);
  const toggle = (id: string) => {
    const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
    setIds(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* trình duyệt chặn lưu: dấu tích chỉ giữ tới khi rời trang */
    }
  };
  return [ids, toggle] as const;
}

function Card({ id, title, icon: Icon, tint, aside, className, children }: { id: string; title: string; icon: LucideIcon; tint: string; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className={cn('min-w-0 scroll-mt-32 rounded-sm border border-ivory-300 bg-white p-4', className)}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg text-white', tint)}>
          <Icon aria-hidden className="size-4" />
        </span>
        <h2 id={`${id}-t`} className="font-serif text-[18px] font-semibold text-navy-900">
          {title}
        </h2>
        {aside && <div className="ml-auto">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

// ───────────────────────── Đầu trang ─────────────────────────

function Header({ d, board, onFinish }: { d: JournalDetail; board?: LessonBoard; onFinish: () => void }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(t);
  }, []);
  const c = lessonClock(d, now);
  return (
    <header className="rounded-2xl bg-navy-900 p-4 text-ivory-50 sm:p-5">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-64">
          <p className="tabular text-[13px] text-navy-100/80">
            {dowLong(d.date)} {dmy(d.date)} · Tiết {d.period} · {d.startTime} – {d.endTime}
            {d.room ? ` · ${d.room}` : ''}
          </p>
          <h1 className="mt-1 font-serif text-[30px] font-semibold leading-9">Lớp {d.class.name}</h1>
          <p className="mt-1 text-[15px] text-sun-500">{d.topic ?? d.lessonPlan?.title ?? d.subject}</p>
          {d.note && <p className="mt-1 whitespace-pre-line text-[13.5px] text-navy-100/80">{d.note}</p>}
        </div>
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          {c && (
            <p className="inline-flex items-center gap-1.5 text-[14px] font-medium" aria-live="off">
              <Clock aria-hidden className="size-4 text-sun-500" /> {c.text}
            </p>
          )}
          {!d.future && (
            <button type="button" onClick={onFinish} className="inline-flex h-10 items-center gap-2 rounded-xs bg-sun-500 px-4 text-[14px] font-semibold text-navy-950 hover:bg-sun-500/90">
              <NotebookPen aria-hidden className="size-4" /> {d.journal ? 'Xem lại nhật ký' : 'Kết thúc tiết'}
            </button>
          )}
        </div>
      </div>
      {c?.progress != null && (
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Thời gian tiết học" aria-valuenow={Math.round(c.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-sun-500" style={{ width: `${c.progress * 100}%` }} />
        </div>
      )}
      {board && board.day.length > 1 && (
        <nav aria-label="Các tiết trong ngày" className="mt-4 flex flex-wrap gap-1.5">
          {board.day.map((l) => (
            <Link
              key={l.id}
              href={`/teacher/lesson/${l.id}`}
              aria-current={l.id === d.id ? 'page' : undefined}
              className={cn('tabular inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px]', l.id === d.id ? 'bg-ivory-50 font-semibold text-navy-900' : 'bg-white/10 hover:bg-white/20')}
            >
              Tiết {l.period} · {l.className}
              {l.written && <Check aria-label="đã ghi nhật ký" className="size-3.5" />}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}

// ───────────────────────── Các phần của tiết ─────────────────────────

function Before({ d }: { d: JournalDetail }) {
  const p = d.previous;
  return (
    <Card id="truoc" title="Tiết trước" icon={History} tint="bg-amber-600" className="order-1">
      {p ? (
        <div className="space-y-2 text-[14px]">
          <p>
            <span className="text-muted">
              {dayMonth(p.date)}, tiết {p.period}:
            </span>{' '}
            {p.contentTaught}
          </p>
          {p.nextSteps && (
            <p className="whitespace-pre-line rounded-xs bg-sun-100 px-3 py-2">
              <b>Đã dặn cho tiết này:</b> {p.nextSteps}
            </p>
          )}
          {p.homework && (
            <p className="whitespace-pre-line rounded-xs bg-sky-100 px-3 py-2">
              <b>Bài về nhà:</b> {p.homework}
            </p>
          )}
          {!!p.studentNotes?.length && (
            <div>
              <p className="font-medium">Em cần để ý</p>
              <ul className="mt-1 space-y-1">
                {p.studentNotes.map((n) => (
                  <li key={n.studentId}>
                    <Link href={`/teacher/students/${n.studentId}`} className="font-medium text-navy-700 hover:underline">
                      {n.fullName}
                    </Link>
                    <span className="text-muted">: {n.note}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <p className="text-[14px] text-muted">Chưa có nhật ký nào của lớp trước tiết này. Sau khi thầy cô ghi nhật ký, dặn dò sẽ hiện ở đây vào tiết kế tiếp.</p>
      )}
    </Card>
  );
}

const HOMEWORK = CONDUCT_PRESETS.find((p) => p.reason === 'Chưa làm bài tập')!;

function Work({ d, work }: { d: JournalDetail; work: LessonBoard['work'] }) {
  const { give, pending } = useGivePoints(d.class.id);
  const [open, setOpen] = useState<string | null>(null);
  if (!work.length) return null;
  return (
    <Card id="bai-tap" title="Bài đã giao" icon={ListTodo} tint="bg-sky-600" className="order-2">
      <ul className="space-y-3">
        {work.map((w) => {
          const done = w.total - w.missing.length;
          return (
            <li key={w.id} className="text-[14px]">
              <Link href={w.game ? `/teacher/games/${w.id}` : w.practiceId ? `/teacher/scratch/${w.practiceId}` : `/teacher/assignments/${w.id}`} className="break-words font-medium text-navy-900 hover:underline">
                {w.title}
              </Link>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                <span className="tabular">
                  {w.game ? 'Đã chơi' : 'Đã nộp'} {done}/{w.total}
                </span>
                {w.dueAt && <span className="tabular">Hạn {dayMonth(ymdOf(w.dueAt))}</span>}
                {w.missing.length > 0 && (
                  <button type="button" aria-expanded={open === w.id} onClick={() => setOpen(open === w.id ? null : w.id)} className="min-h-8 font-medium text-coral-600 hover:underline">
                    {open === w.id ? 'Ẩn' : `Còn ${w.missing.length} em chưa làm`}
                  </button>
                )}
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ivory-200" aria-hidden>
                <div className="h-full bg-leaf-600" style={{ width: `${w.total ? (done / w.total) * 100 : 0}%` }} />
              </div>
              {open === w.id && (
                <div className="mt-2 rounded-xs bg-ivory-100 p-3 text-[13.5px]">
                  <p>{w.missing.map((s) => s.fullName).join(', ')}</p>
                  {!d.future && (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="mt-2"
                      disabled={pending}
                      onClick={() => give({ studentIds: w.missing.map((s) => s.studentId), points: HOMEWORK.points, reason: HOMEWORK.reason, date: d.date }, `${w.missing.length} em`)}
                    >
                      Trừ {-HOMEWORK.points} điểm mỗi em: {HOMEWORK.reason}
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Vừa đủ số hàng cho sĩ số, không có hàng trống thừa */
function tempLayout(students: SeatingStudent[]) {
  const base = defaultSeating(students.length);
  return arrangeSeats({ ...base, rows: Math.ceil(students.length / base.cols) }, students, 'NUMBER');
}

function ClassMap({ d, hands, onDirty }: { d: JournalDetail; hands: Map<string, number>; onDirty: (v: boolean) => void }) {
  const q = useSeating(d.class.id);
  const [mode, setMode] = useState<'attendance' | 'points' | 'groups'>('attendance');
  const [flipped, setFlipped] = useState(true);
  const [planId, setPlanId] = useState<string | null>(null);
  const data = q.data;
  const saved = data?.plans.find((p) => p.id === planId) ?? data?.plans[0];
  // Lớp chưa có sơ đồ vẫn điểm danh được: tạm xếp theo số thứ tự, không lưu
  const plan = useMemo(() => saved ?? (data?.students.length ? { layout: tempLayout(data.students) } : null), [saved, data]);
  const lesson = useMemo(() => ({ id: d.id, date: d.date }), [d.id, d.date]);

  return (
    <Card
      id="lop"
      title="Lớp học"
      icon={Users}
      tint="bg-leaf-600"
      className="order-3"
      aside={
        plan &&
        mode !== 'groups' && (
          <Button variant="ghost" size="sm" aria-pressed={flipped} onClick={() => setFlipped(!flipped)}>
            <ArrowUpDown aria-hidden className="size-4" /> {flipped ? 'Nhìn từ cuối lớp' : 'Nhìn từ bàn giáo viên'}
          </Button>
        )
      }
    >
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={6} />}
      {data && !data.students.length && (
        <EmptyState
          icon={<Users aria-hidden />}
          title="Lớp chưa có học sinh"
          action={
            <Link href={`/teacher/classes/${d.class.id}`} className={buttonClass('primary', 'sm')}>
              Thêm học sinh
            </Link>
          }
        />
      )}
      {data && plan && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Chế độ" className="flex rounded-xs border border-ivory-300 bg-white p-0.5">
              {(
                [
                  ['attendance', 'Điểm danh'],
                  ['points', 'Cộng, trừ điểm'],
                  ['groups', 'Chia nhóm'],
                ] as const
              ).map(([k, label]) => (
                <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={cn('h-9 rounded-xs px-2.5 text-[13.5px] font-medium sm:px-3', mode === k ? 'bg-navy-900 text-ivory-50' : 'text-muted hover:text-ink')}>
                  {label}
                </button>
              ))}
            </div>
            {mode !== 'groups' && data.plans.length > 1 && (
              <select aria-label="Sơ đồ" value={saved?.id} onChange={(e) => setPlanId(e.target.value)} className="h-10 max-w-44 rounded-xs border border-ivory-300 bg-white px-2 text-[13.5px]">
                {data.plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            {mode !== 'groups' && !saved && (
              <Link href={`/teacher/seating?class=${d.class.id}`} className="text-[13px] font-medium text-navy-700 hover:underline">
                Đang tạm xếp theo số thứ tự. Tạo sơ đồ chỗ ngồi
              </Link>
            )}
          </div>
          {/* Giữ cả hai để chuyển qua lại không mất dấu điểm danh chưa lưu */}
          <div className={cn(mode !== 'attendance' && 'hidden')}>
            <AttendanceMode data={data} plan={plan} flipped={flipped} hands={hands} lesson={lesson} onDirty={onDirty} />
          </div>
          <div className={cn(mode !== 'points' && 'hidden')}>
            <PointsMode data={data} plan={plan} flipped={flipped} hands={hands} date={d.date} />
          </div>
          {mode === 'groups' && <GroupMode classId={d.class.id} className={d.class.name} entryId={d.id} date={d.date === todayYmd() ? undefined : d.date} />}
        </>
      )}
    </Card>
  );
}

function Oral({ d, oral }: { d: JournalDetail; oral: LessonBoard['oral'] }) {
  const sp = new URLSearchParams({ classId: d.class.id, date: d.date, entry: d.id });
  if (d.topic) sp.set('lesson', d.topic);
  return (
    <Card id="bai-cu" title="Kiểm tra bài cũ" icon={Dices} tint="bg-coral-600" className="order-4">
      {oral.length > 0 ? (
        <ul className="mb-3 flex flex-wrap gap-1.5">
          {oral.map((o) => (
            <li key={o.studentId} className="inline-flex items-center gap-1.5 rounded-full bg-ivory-100 px-3 py-1 text-[13.5px]">
              {o.fullName} <b className={cn('tabular', o.score < 5 ? 'text-coral-600' : 'text-leaf-600')}>{String(o.score).replace('.', ',')}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-3 text-[14px] text-muted">Quay tên ngẫu nhiên, tự bỏ qua em vắng. Điểm vào thẳng sổ điểm.</p>
      )}
      <Link href={`/teacher/oral-check?${sp}`} className={buttonClass('secondary')}>
        <Dices aria-hidden className="size-4" /> {oral.length ? 'Gọi thêm em' : 'Gọi tên kiểm tra'}
      </Link>
    </Card>
  );
}

function WarmUp({ d }: { d: JournalDetail }) {
  const q = useGames();
  const [all, setAll] = useState(false);
  const [live, setLive] = useState<GameListItem | null>(null);
  const games = (q.data ?? [])
    .filter((g) => isLiveTemplate(g.template) && g.itemCount > 0)
    .map((g) => ({ g, mine: g.classes.some((c) => c.id === d.class.id) }))
    .sort((a, b) => Number(b.mine) - Number(a.mine) || b.g.updatedAt.localeCompare(a.g.updatedAt));
  return (
    <Card id="khoi-dong" title="Trò chơi" icon={Gamepad2} tint="bg-grape-600" className="order-5">
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={3} />}
      {q.isSuccess && !games.length && (
        <p className="text-[14px] text-muted">
          Chưa có trò chơi nào để thi đấu.{' '}
          <Link href="/teacher/games/new" className="font-medium text-navy-700 hover:underline">
            Tạo trò chơi
          </Link>
        </p>
      )}
      <ul className="space-y-2">
        {(all ? games : games.slice(0, 3)).map(({ g, mine }) => {
          const Icon = TEMPLATE_ICON[g.template];
          return (
            <li key={g.id} className="flex items-center gap-3 rounded-sm border border-ivory-200 p-2">
              <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg text-white', COLOR[GAME_TEMPLATE_INFO[g.template].color].bg)}>
                <Icon aria-hidden className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <Link href={`/teacher/games/${g.id}`} className="line-clamp-2 text-[14px] font-medium hover:underline">
                  {g.title}
                </Link>
                <span className="text-[12.5px] text-muted">
                  {g.itemCount} câu{mine ? ' · đã giao lớp này' : ''}
                </span>
              </span>
              {!d.future && (
                <Button size="sm" variant="secondary" aria-label={`Thi đấu: ${g.title}`} onClick={() => setLive(g)}>
                  <Radio aria-hidden className="size-3.5 text-coral-600" /> Chơi
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {games.length > 3 && (
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => setAll(!all)}>
          {all ? 'Thu gọn' : `Xem cả ${games.length} trò chơi`}
        </Button>
      )}
      {live && <LiveLaunchDialog game={live} classId={d.class.id} onClose={() => setLive(null)} />}
    </Card>
  );
}

function PlanSteps({ plan, done, toggle }: { plan: LessonPlanDetail; done: string[]; toggle: (id: string) => void }) {
  if (!plan.activities.length) return <p className="text-[14px] text-muted">Giáo án chưa có hoạt động nào.</p>;
  return (
    <ol className="space-y-2">
      {plan.activities.map((a, i) => {
        const key = String(i);
        const ok = done.includes(key);
        const parts = [
          ['Mục tiêu', a.objective],
          ['Nội dung', a.content],
          ['Tổ chức thực hiện', a.organization],
          ['Sản phẩm', a.product],
          ['Đánh giá', a.assessment],
        ].filter((x): x is [string, string] => !!x[1]?.trim());
        return (
          <li key={a.id} className={cn('flex gap-3 rounded-sm border p-3', ok ? 'border-leaf-600/30 bg-leaf-100/50' : 'border-ivory-300')}>
            <button
              type="button"
              role="checkbox"
              aria-checked={ok}
              aria-label={`Đã dạy xong: ${a.title}`}
              onClick={() => toggle(key)}
              className={cn('grid size-8 shrink-0 place-items-center rounded-full border-2', ok ? 'border-leaf-600 bg-leaf-600 text-white' : 'border-ivory-300 bg-white text-transparent hover:border-leaf-600')}
            >
              <Check aria-hidden className="size-4" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-medium', PHASES[a.phase].color)}>{PHASES[a.phase].label}</span>
                <span className="tabular text-[13px] text-muted">{a.durationMinutes} phút</span>
              </p>
              <p className={cn('mt-1 break-words text-[15px] font-semibold', ok ? 'text-muted' : 'text-navy-900')}>{a.title}</p>
              {parts.length > 0 && (
                <details className="mt-1">
                  <summary className="cursor-pointer py-1 text-[13.5px] font-medium text-navy-700">Xem chi tiết</summary>
                  <dl className="mt-1 space-y-2 text-[14px]">
                    {parts.map(([label, text]) => (
                      <div key={label}>
                        <dt className="text-[13px] font-semibold text-muted">{label}</dt>
                        <dd className="whitespace-pre-line break-words">{text}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Plan({ d, plan, done, toggle }: { d: JournalDetail; plan: ReturnType<typeof useLessonPlan>; done: string[]; toggle: (id: string) => void }) {
  const has = !!d.lessonPlan;
  const [change, setChange] = useState(false);
  return (
    <Card
      id="giao-an"
      title="Bài dạy"
      icon={BookOpenText}
      tint="bg-teal-600"
      className="order-6"
      aside={
        has && (
          <Button variant="ghost" size="sm" aria-expanded={change} onClick={() => setChange(!change)}>
            {change ? 'Xong' : 'Đổi bài, giáo án'}
          </Button>
        )
      }
    >
      {(!has || change) && (
        <div className="mb-4">
          {!has && <p className="mb-3 text-[14px] text-muted">Gắn giáo án để các hoạt động hiện ngay ở đây khi lên lớp.</p>}
          <LessonPickers lesson={{ id: d.id, class: d.class, curriculumLesson: d.curriculumLesson ?? null, lessonPlan: d.lessonPlan }} />
        </div>
      )}
      {d.curriculumLesson?.objectives && (
        <div className="mb-4 rounded-xs bg-ivory-100 px-3 py-2 text-[14px]">
          <b>Yêu cầu cần đạt</b>
          <p className="whitespace-pre-line">{d.curriculumLesson.objectives}</p>
        </div>
      )}
      {has && plan.isError && <ErrorState error={plan.error} onRetry={() => plan.refetch()} />}
      {has && plan.isPending && <ListSkeleton rows={4} />}
      {has && plan.data && (
        <>
          <p className="mb-3 text-[14px]">
            <Link href={`/teacher/lesson-plans/${plan.data.id}`} className="font-medium text-navy-700 hover:underline">
              {plan.data.title}
            </Link>
            {plan.data.equipment && <span className="mt-1 block whitespace-pre-line text-muted">Chuẩn bị: {plan.data.equipment}</span>}
          </p>
          <PlanSteps plan={plan.data} done={done} toggle={toggle} />
        </>
      )}
    </Card>
  );
}

// ───────────────────────── Trang ─────────────────────────

const JUMPS = [
  ['truoc', 'Tiết trước'],
  ['lop', 'Điểm danh'],
  ['bai-cu', 'Bài cũ'],
  ['khoi-dong', 'Trò chơi'],
  ['giao-an', 'Bài dạy'],
] as const;

export function LessonPage({ id }: { id: string }) {
  const q = useJournalEntry(id);
  const board = useLessonBoard(id);
  const d = q.data;
  const plan = useLessonPlan(d?.lessonPlan?.id ?? '', !!d?.lessonPlan);
  const [done, toggle] = useTicks(`lesson-done:${id}:${d?.lessonPlan?.id ?? ''}`);
  const [writing, setWriting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const onDirty = useCallback((v: boolean) => setDirty(v), []);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const live = !!d && d.status !== 'CANCELLED' && d.status !== 'RESCHEDULED' && helpLive(d, now);
  const help = useHelp(id, live);
  const hands = useMemo(() => new Map((live ? (help.data?.hands ?? []) : []).map((h, i) => [h.studentId, i + 1])), [help.data, live]);

  // Chưa lưu điểm danh mà đóng tab: trình duyệt hỏi lại
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stop);
    return () => window.removeEventListener('beforeunload', stop);
  }, [dirty]);

  if (q.isError)
    return (
      <div className="space-y-4">
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
        <Link href="/teacher/lesson" className={buttonClass('secondary')}>
          Xem các tiết hôm nay
        </Link>
      </div>
    );
  if (!d) return <ListSkeleton rows={8} />;
  if (d.status === 'CANCELLED' || d.status === 'RESCHEDULED')
    return (
      <EmptyState
        icon={<Clock aria-hidden />}
        title={d.status === 'CANCELLED' ? `Tiết ${d.period} lớp ${d.class.name} ngày ${dmy(d.date)} đã nghỉ` : 'Tiết này đã đổi sang buổi khác'}
        action={
          <Link href="/teacher/schedule" className={buttonClass('primary', 'sm')}>
            Mở thời khóa biểu
          </Link>
        }
      />
    );

  const finish = () => {
    if (dirty) {
      toast.warning('Điểm danh chưa lưu, nên chưa vào nhật ký.', { action: { label: 'Vẫn ghi nhật ký', onClick: () => setWriting(true) } });
      document.getElementById('lop')?.scrollIntoView({ block: 'start' });
      return;
    }
    setWriting(true);
  };

  return (
    <div>
      <Header d={d} board={board.data} onFinish={finish} />
      <nav aria-label="Các phần của tiết" className="sticky top-16 z-10 -mx-4 mt-3 flex gap-1.5 overflow-x-auto bg-ivory-50 px-4 py-2 lg:hidden">
        {JUMPS.filter(([k]) => !d.future || k !== 'lop').map(([k, label]) => (
          <a key={k} href={`#${k}`} className="inline-flex h-9 shrink-0 items-center rounded-full border border-ivory-300 bg-white px-3 text-[13.5px] font-medium">
            {label}
          </a>
        ))}
      </nav>
      {d.future && <p className="mt-4 rounded-sm bg-sky-100 px-4 py-3 text-[14px]">Tiết này chưa tới ngày dạy. Thầy cô xem và chuẩn bị trước được; điểm danh và nhật ký mở từ ngày {dmy(d.date)}.</p>}
      {d.journal && (
        <p className="mt-4 flex items-center gap-2 rounded-sm bg-leaf-100 px-4 py-3 text-[14px]">
          <CircleCheckBig aria-hidden className="size-4 shrink-0 text-leaf-600" /> Tiết này đã ghi nhật ký. Vẫn sửa được điểm danh và nhật ký.
        </p>
      )}
      {live && help.data && <HelpPanel entryId={d.id} data={help.data} />}
      {/* Điện thoại: một cột theo đúng trình tự lên lớp. Máy tính: hai cột. */}
      <div className="mt-4 flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] lg:items-start">
        <div className="contents lg:flex lg:flex-col lg:gap-4">
          {!d.future && <ClassMap key={d.id} d={d} hands={hands} onDirty={onDirty} />}
          <Plan d={d} plan={plan} done={done} toggle={toggle} />
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-4">
          <Before d={d} />
          <Work d={d} work={board.data?.work ?? []} />
          <Oral d={d} oral={board.data?.oral ?? []} />
          <WarmUp d={d} />
        </div>
      </div>
      {!d.future && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-sm border border-ivory-300 bg-white p-4">
          <p className="min-w-0 flex-1 basis-56 text-[14px] text-muted">Hết giờ, nhật ký được điền sẵn từ điểm danh, bài cũ, điểm cộng trừ và phần giáo án chưa dạy tới. Thầy cô chỉ cần xem lại.</p>
          <Button onClick={finish}>
            <NotebookPen aria-hidden className="size-4" /> {d.journal ? 'Xem lại nhật ký' : 'Kết thúc tiết'}
          </Button>
        </div>
      )}
      <JournalDialog entryId={writing ? d.id : null} nextSteps={plan.data ? remainingSteps(plan.data.activities, done) : ''} onClose={() => setWriting(false)} />
    </div>
  );
}

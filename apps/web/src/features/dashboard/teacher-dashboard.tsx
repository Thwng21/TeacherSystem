'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowUpRight, CalendarClock, CalendarDays, Check, CircleDot, Gamepad2, GraduationCap, Presentation, Users } from 'lucide-react';
import { toast } from 'sonner';
import { GAME_TEMPLATE_INFO } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { useGames } from '@/features/games/api';
import { COLOR, TEMPLATE_ICON } from '@/features/games/templates';
import { useUpdateLesson } from '@/features/schedule/api';
import { classColor } from '@/features/schedule/week-utils';
import { Hero, QuickAction } from './hero';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { Figure, SectionRule } from '@/components/ui/page';
import { useSession } from '@/features/auth/session-store';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { greetingPeriod, longDate, relativeTime } from '@/lib/format';
import type { LessonSummary, TeacherDashboard as Data } from '@/types/api';

const LESSON_STATUS: Record<string, { label: string; tone: 'neutral' | 'positive' | 'warning' | 'critical' }> = {
  SCHEDULED: { label: 'Đã lên lịch', tone: 'neutral' },
  TAUGHT: { label: 'Đã dạy', tone: 'positive' },
  CANCELLED: { label: 'Nghỉ', tone: 'critical' },
  MAKEUP: { label: 'Dạy bù', tone: 'warning' },
  RESCHEDULED: { label: 'Đã đổi tiết', tone: 'neutral' },
};

const ACTION_LABELS: Record<string, string> = {
  'class.create': 'Tạo lớp',
  'class.update': 'Cập nhật lớp',
  'class.add_students': 'Thêm học sinh vào lớp',
  'class.issue_credentials': 'Cấp mật khẩu hàng loạt',
  'class.export_roster': 'Xuất danh sách lớp',
  'student.update': 'Cập nhật thông tin học sinh',
  'student.reset_password': 'Cấp lại mật khẩu học sinh',
  'student.transfer': 'Chuyển lớp cho học sinh',
  'student.deactivate': 'Ngừng kích hoạt tài khoản học sinh',
  'student.activate': 'Kích hoạt lại tài khoản học sinh',
  'auth.change_password': 'Đổi mật khẩu',
};

/** Đọc lời gọi trong hồ sơ: "thầy Thương" từ displayName "Thầy Thương". */
function salutation(displayName: string | null | undefined, fullName: string | undefined): string {
  if (displayName) return displayName.charAt(0).toLowerCase() + displayName.slice(1);
  return fullName ?? '';
}

function LessonRow({ lesson }: { lesson: LessonSummary }) {
  const st = LESSON_STATUS[lesson.status];
  const update = useUpdateLesson();
  const color = classColor(lesson.class.id);
  return (
    <li className="grid grid-cols-[52px_minmax(0,1fr)] items-start gap-x-4 gap-y-2 border-b border-ivory-200 py-4 last:border-0 sm:grid-cols-[56px_minmax(0,1fr)_auto]">
      <div className={cn('rounded-sm border-l-4 py-1 text-center', color.bg, color.border)}>
        <div className="eyebrow !text-[10px]">Tiết</div>
        <div className="tabular font-serif text-[26px] font-semibold leading-8 text-navy-900">{lesson.period}</div>
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="break-words text-[17px] font-semibold text-ink">Lớp {lesson.class.name}</span>
          <span className="tabular text-[13px] text-subtle">
            {lesson.startTime}–{lesson.endTime}
            {lesson.room ? ` · ${lesson.room}` : ''}
          </span>
        </div>
        <div className="mt-0.5 truncate text-muted">{lesson.curriculumLesson?.title ?? lesson.subject}</div>
      </div>
      <div className="col-start-2 flex flex-wrap items-center gap-2 sm:col-start-auto sm:justify-end">
        <Badge tone={st.tone}>{st.label}</Badge>
        {lesson.status !== 'CANCELLED' && lesson.status !== 'RESCHEDULED' && (
          <Link href={`/teacher/lesson/${lesson.id}`} className={buttonClass('primary', 'sm')}>
            <Presentation aria-hidden className="size-3.5" /> Vào tiết
          </Link>
        )}
        {(lesson.status === 'SCHEDULED' || lesson.status === 'MAKEUP') && (
          <Button
            size="sm"
            variant="secondary"
            loading={update.isPending}
            onClick={async () => {
              try {
                await update.mutateAsync({ id: lesson.id, status: 'TAUGHT' });
                toast.success(`Đã ghi nhận: dạy xong tiết ${lesson.period} lớp ${lesson.class.name}`);
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Không cập nhật được');
              }
            }}
          >
            <Check aria-hidden className="size-3.5 text-positive" /> Đã dạy
          </Button>
        )}
      </div>
    </li>
  );
}

function OpenGames() {
  const games = useGames();
  const open = (games.data ?? []).filter((g) => g.status === 'PUBLISHED').slice(0, 4);
  return (
    <section aria-labelledby="games">
      <SectionRule
        id="games"
        title="Trò chơi đang mở"
        aside={
          <Link href="/teacher/games" className="inline-flex items-center gap-1 text-navy-700 hover:underline">
            Tất cả <ArrowUpRight aria-hidden className="size-3.5" />
          </Link>
        }
      />
      {games.isPending ? (
        <Skeleton className="h-20" />
      ) : open.length === 0 ? (
        <p className="text-[13px] text-muted">
          Chưa có trò chơi nào đang mở.{' '}
          <Link href="/teacher/games" className="font-medium text-navy-700 hover:underline">
            Tạo trò chơi ôn bài →
          </Link>
        </p>
      ) : (
        <ul className="space-y-2">
          {open.map((g) => {
            const info = GAME_TEMPLATE_INFO[g.template];
            const Icon = TEMPLATE_ICON[g.template];
            const c = COLOR[info.color];
            return (
              <li key={g.id}>
                <Link href={`/teacher/games/${g.id}`} className="flex items-center gap-3 rounded-sm border border-ivory-300 bg-white p-2.5 hover:shadow-paper">
                  <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg text-white', c.bg)}>
                    <Icon aria-hidden className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium">{g.title}</span>
                    <span className="block truncate text-[12px] text-muted">
                      {g.classes.map((k) => k.name).join(', ')} · {g.players} học sinh đã chơi
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function TeacherDashboard() {
  const user = useSession((s) => s.user);
  const q = useQuery({ queryKey: ['dashboard', 'teacher'], queryFn: () => api<Data>('/dashboard/teacher') });
  const d = q.data;

  return (
    <div>
      <Hero
        eyebrow={
          <>
            {longDate()}
            {d?.currentTerm && ` · ${d.currentTerm.name}`}
            {d?.academicYear && ` · Năm học ${d.academicYear.name}`}
          </>
        }
        title={
          <>
            {greetingPeriod()}, {salutation(user?.displayName, user?.fullName)}!
          </>
        }
        subtitle={
          d ? (
            d.totals.lessonsToday > 0 ? (
              <>
                Hôm nay thầy có <b className="text-sun-500">{d.totals.lessonsToday} tiết</b> dạy
                {d.nextLesson && d.nextLesson.date?.slice(0, 10) === d.today ? ` — tiết tới: lớp ${d.nextLesson.class.name} lúc ${d.nextLesson.startTime}.` : '.'}
              </>
            ) : (
              'Hôm nay chưa có tiết nào trong thời khóa biểu.'
            )
          ) : (
            ' '
          )
        }
      />

      <nav aria-label="Thao tác nhanh" className="mt-5 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
        <QuickAction href="/teacher/schedule" icon={CalendarDays} label="Thời khóa biểu" hint="Xếp tiết, đổi tiết, dạy bù" tone="bg-sky-600" />
        <QuickAction href="/teacher/games/new" icon={Gamepad2} label="Tạo trò chơi" hint="8 mẫu: đố vui, ghép đôi…" tone="bg-grape-600" />
        <QuickAction href="/teacher/classes" icon={GraduationCap} label="Lớp học" hint="Tạo lớp, nhập danh sách" tone="bg-amber-600" />
        <QuickAction href="/teacher/students" icon={Users} label="Học sinh" hint="Tìm, cấp lại mật khẩu" tone="bg-rose-600" />
      </nav>

      {q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}

      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        {/* Cột chính: lịch hôm nay + lớp đang dạy */}
        <div className="lg:col-span-8">
          <section aria-labelledby="today">
            <SectionRule
              id="today"
              title="Lịch dạy hôm nay"
              aside={
                <Link href="/teacher/schedule" className="inline-flex items-center gap-1 text-navy-700 hover:underline">
                  {d ? `${d.todayLessons.length} tiết · ` : ''}Cả tuần <ArrowUpRight aria-hidden className="size-3.5" />
                </Link>
              }
            />
            {q.isPending ? (
              <div className="space-y-4 py-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-14" />
                ))}
              </div>
            ) : d && d.todayLessons.length > 0 ? (
              <ol>
                {d.todayLessons.map((l) => (
                  <LessonRow key={l.id} lesson={l} />
                ))}
              </ol>
            ) : (
              <EmptyState
                icon={<CalendarClock aria-hidden />}
                title="Hôm nay không có tiết dạy trong thời khóa biểu"
                description="Xếp tiết một lần và chọn lặp hằng tuần — cả học kỳ sẽ có lịch, và lịch hôm nay tự hiện ở đây."
                action={
                  <Link href="/teacher/schedule" className="text-[13px] font-medium text-navy-700 hover:underline">
                    Mở Thời khóa biểu →
                  </Link>
                }
              />
            )}
          </section>

          <section aria-labelledby="classes" className="mt-10">
            <SectionRule
              id="classes"
              title="Lớp đang dạy"
              aside={
                <Link href="/teacher/classes" className="inline-flex items-center gap-1 text-navy-700 hover:underline">
                  Tất cả lớp <ArrowUpRight aria-hidden className="size-3.5" />
                </Link>
              }
            />
            {q.isPending ? (
              <Skeleton className="h-32" />
            ) : d && d.classes.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="sr-only">
                    <tr>
                      <th>Lớp</th>
                      <th>Sĩ số</th>
                      <th>Tài khoản</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.classes.map((c) => (
                      <tr key={c.id} className="group border-b border-ivory-200 last:border-0">
                        <td className="py-3 pr-4">
                          <Link href={`/teacher/classes/${c.id}`} className="font-serif text-[19px] font-semibold text-navy-900 group-hover:underline">
                            {c.name}
                          </Link>
                          <span className="ml-3 text-[13px] text-subtle">
                            Khối {c.gradeLevel}
                            {c.room ? ` · ${c.room}` : ''}
                          </span>
                        </td>
                        <td className="tabular py-3 pr-4 text-right text-muted">{c.studentCount} học sinh</td>
                        <td className="py-3 text-right">
                          {c.studentCount === 0 ? (
                            <Badge>Chưa có học sinh</Badge>
                          ) : c.neverLoggedIn > 0 ? (
                            <Badge tone="warning">{c.neverLoggedIn} chưa đăng nhập</Badge>
                          ) : (
                            <Badge tone="positive">Đã kích hoạt đủ</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title="Thầy chưa có lớp nào trong năm học này"
                description="Tạo lớp, nhập danh sách học sinh từ Excel và phát phiếu tài khoản cho các em."
                action={
                  <Link href="/teacher/classes" className="text-[13px] font-medium text-navy-700 hover:underline">
                    Đi đến Lớp học →
                  </Link>
                }
              />
            )}
          </section>
        </div>

        {/* Cột phụ */}
        <aside className="flex flex-col gap-9 lg:col-span-4">
          <OpenGames />

          <section aria-labelledby="next" className="rounded-sm bg-navy-900 px-5 py-5 text-ivory-50">
            <h2 id="next" className="eyebrow !text-navy-300">
              Tiết tiếp theo
            </h2>
            {q.isPending ? (
              <Skeleton className="mt-3 h-12 !bg-navy-800" />
            ) : d?.nextLesson ? (
              <div className="mt-2">
                <div className="font-serif text-[24px] font-semibold">Lớp {d.nextLesson.class.name}</div>
                <div className="tabular text-[13px] text-navy-100/80">
                  {d.nextLesson.date && d.nextLesson.date.slice(0, 10) !== d.today ? `${longDate(d.nextLesson.date.slice(0, 10))} · ` : ''}
                  Tiết {d.nextLesson.period} · {d.nextLesson.startTime}–{d.nextLesson.endTime}
                  {d.nextLesson.room ? ` · ${d.nextLesson.room}` : ''}
                </div>
                {d.nextLesson.curriculumLesson && <div className="mt-2 text-[14px]">{d.nextLesson.curriculumLesson.title}</div>}
                <Link href={`/teacher/lesson/${d.nextLesson.id}`} className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xs bg-sun-500 px-3.5 text-[13.5px] font-semibold text-navy-950 hover:bg-sun-500/90">
                  <Presentation aria-hidden className="size-4" /> {d.nextLesson.date && d.nextLesson.date.slice(0, 10) !== d.today ? 'Xem trước tiết' : 'Vào tiết'}
                </Link>
              </div>
            ) : (
              <p className="mt-2 text-[13px] leading-5 text-navy-100/75">Chưa có tiết nào được lên lịch.</p>
            )}
          </section>

          <section aria-labelledby="tasks">
            <SectionRule id="tasks" title="Việc cần làm" aside={d ? d.tasks.length : undefined} />
            {q.isPending ? (
              <Skeleton className="h-24" />
            ) : d && d.tasks.length > 0 ? (
              <ul className="flex flex-col">
                {d.tasks.map((t, i) => (
                  <li key={i} className="border-b border-ivory-200 last:border-0">
                    <Link href={t.href} className="group flex gap-3 py-3">
                      {t.severity === 'warning' ? (
                        <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                      ) : (
                        <CircleDot aria-hidden className="mt-0.5 size-4 shrink-0 text-navy-600" />
                      )}
                      <span>
                        <span className="block font-medium text-ink group-hover:underline">{t.title}</span>
                        <span className="block text-[13px] text-muted">{t.detail}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-muted">Không có việc tồn đọng từ dữ liệu lớp học.</p>
            )}
          </section>

          <section aria-labelledby="figures">
            <SectionRule id="figures" title="Số liệu" />
            {q.isPending || !d ? (
              <Skeleton className="h-40" />
            ) : (
              <div>
                <Figure label="Lớp đang dạy" value={d.totals.classes} />
                <Figure label="Học sinh" value={d.totals.students} />
                <Figure
                  label="Chưa đăng nhập lần đầu"
                  value={d.totals.accountsPendingFirstLogin}
                  tone={d.totals.accountsPendingFirstLogin > 0 ? 'warning' : undefined}
                />
                {d.totals.inactiveAccounts > 0 && <Figure label="Tài khoản ngừng kích hoạt" value={d.totals.inactiveAccounts} tone="critical" />}
              </div>
            )}
          </section>

          <section aria-labelledby="activity">
            <SectionRule id="activity" title="Hoạt động gần đây" />
            {d && d.recentActivity.length > 0 ? (
              <ul className="space-y-2.5">
                {d.recentActivity.map((a) => (
                  <li key={a.id} className={cn('flex justify-between gap-3 text-[13px]')}>
                    <span className="text-ink">{ACTION_LABELS[a.action] ?? a.action}</span>
                    <time className="shrink-0 text-subtle" dateTime={a.createdAt} suppressHydrationWarning>
                      {relativeTime(a.createdAt)}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              !q.isPending && <p className="text-[13px] text-muted">Chưa có hoạt động nào.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

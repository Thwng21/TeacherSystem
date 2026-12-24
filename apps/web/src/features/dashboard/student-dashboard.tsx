'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, CalendarRange, FileQuestion, FolderOpen, Gamepad2, Play } from 'lucide-react';
import { GAME_TEMPLATE_INFO } from '@teacheros/shared';
import { SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { useSession } from '@/features/auth/session-store';
import { useStudentGames } from '@/features/games/api';
import { COLOR, TEMPLATE_ICON } from '@/features/games/templates';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime, givenName, greetingPeriod, longDate } from '@/lib/format';
import type { StudentDashboard as Data } from '@/types/api';
import { Hero, QuickAction } from './hero';
import { FeedList, TodoList } from './student-feed';

export function StudentDashboard() {
  const user = useSession((s) => s.user);
  const q = useQuery({ queryKey: ['dashboard', 'student'], queryFn: () => api<Data>('/dashboard/student') });
  const games = useStudentGames();
  const todoGames = (games.data ?? []).filter((g) => g.attempts === 0 && !g.closed);
  const d = q.data;
  const name = user?.displayName || givenName(user?.fullName ?? '');

  return (
    <div>
      <Hero
        eyebrow={longDate()}
        title={
          <>
            {greetingPeriod()}, {name}!
          </>
        }
        subtitle={d?.classes[0] ? `Lớp ${d.classes.map((c) => c.name).join(', ')} · Năm học ${d.classes[0].academicYear}` : ' '}
      />

      <nav aria-label="Thao tác nhanh" className="mt-5 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4">
        <QuickAction
          href="/student/assignments"
          icon={FileQuestion}
          label="Bài tập"
          hint={(() => {
            const n = d?.todo.filter((t) => t.kind !== 'game').length ?? 0;
            return n ? `${n} bài chưa làm` : 'Làm bài, xem kết quả';
          })()}
          tone="bg-coral-600"
        />
        <QuickAction href="/student/library" icon={FolderOpen} label="Tài liệu" hint="Bài học, tài liệu thầy cô gửi" tone="bg-amber-600" />
        <QuickAction href="/student/games" icon={Gamepad2} label="Trò chơi học tập" hint={todoGames.length ? `${todoGames.length} trò chơi chờ em` : 'Ôn bài qua trò chơi'} tone="bg-grape-600" />
        <QuickAction href="/student/schedule" icon={CalendarRange} label="Lịch học" hint="Các tiết học trong tuần" tone="bg-sky-600" />
      </nav>

      {q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}

      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-10 lg:col-span-8">
          <section aria-labelledby="st-todo">
            <SectionRule
              id="st-todo"
              title={d?.todo.length ? `Việc em cần làm (${d.todo.length})` : 'Việc em cần làm'}
              aside={
                <Link href="/student/assignments" className="text-navy-700 hover:underline">
                  Bài tập →
                </Link>
              }
            />
            {q.isPending ? <Skeleton className="h-24" /> : d ? <TodoList items={d.todo} /> : null}
          </section>

          <section aria-labelledby="st-feed">
            <SectionRule id="st-feed" title="Mới từ thầy cô" />
            {q.isPending ? <Skeleton className="h-40" /> : d ? <FeedList items={d.feed} /> : null}
          </section>

          <section aria-labelledby="st-today">
            <SectionRule id="st-today" title="Hôm nay em học" />
            {q.isPending ? (
              <Skeleton className="h-20" />
            ) : d && d.todayLessons.length > 0 ? (
              <ol className="grid gap-3 sm:grid-cols-2">
                {d.todayLessons.map((l) => (
                  <li key={l.id} className="flex items-start gap-3.5 rounded-sm border border-ivory-300 bg-white p-3.5 shadow-paper">
                    <div className="grid size-14 shrink-0 place-content-center rounded-xl bg-navy-100 text-center text-navy-900">
                      <span className="text-[11px] leading-3">Tiết</span>
                      <span className="tabular font-serif text-[24px] font-semibold leading-7">{l.period}</span>
                    </div>
                    <div className="min-w-0">
                      <div className="font-medium">
                        {l.subject} · {l.startTime}–{l.endTime}
                        {l.room ? ` · ${l.room}` : ''}
                      </div>
                      <div className="text-[13px] text-muted">{l.status === 'CANCELLED' ? 'Tiết nghỉ' : (l.curriculumLesson?.title ?? `Lớp ${l.class.name}`)}</div>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState icon={<CalendarClock aria-hidden />} title="Hôm nay chưa có tiết Tin học nào trên lịch" description="Lịch học sẽ hiện ở đây khi thầy/cô xếp thời khóa biểu cho lớp em." />
            )}
          </section>

          <section aria-labelledby="st-games">
            <SectionRule
              id="st-games"
              title="Trò chơi ôn bài"
              aside={
                <Link href="/student/games" className="text-navy-700 hover:underline">
                  Tất cả →
                </Link>
              }
            />
            {games.isPending ? (
              <Skeleton className="h-20" />
            ) : todoGames.length === 0 ? (
              <EmptyState icon={<Gamepad2 aria-hidden />} title="Em đã chơi hết các trò chơi được giao" description="Khi thầy/cô giao trò chơi mới, trò chơi sẽ hiện ở đây." />
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {todoGames.slice(0, 4).map((g) => {
                  const info = GAME_TEMPLATE_INFO[g.template];
                  const Icon = TEMPLATE_ICON[g.template];
                  const c = COLOR[info.color];
                  return (
                    <li key={g.id}>
                      <Link href={`/student/games/${g.id}`} className="flex items-center gap-3 rounded-sm border border-ivory-300 bg-white p-3 transition-shadow hover:shadow-paper">
                        <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl text-white', c.bg)}>
                          <Icon aria-hidden className="size-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{g.title}</span>
                          <span className="block truncate text-[12px] text-muted">
                            {info.name}
                            {g.dueAt ? ` · hạn ${dateTime(g.dueAt)}` : ''}
                          </span>
                        </span>
                        <Play aria-hidden className={cn('size-4 shrink-0 fill-current', c.text)} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <aside className="lg:col-span-4">
          <section aria-labelledby="st-classes">
            <SectionRule id="st-classes" title="Lớp của em" />
            {q.isPending ? (
              <Skeleton className="h-24" />
            ) : d && d.classes.length > 0 ? (
              <ul className="grid gap-3">
                {d.classes.map((c) => (
                  <li key={c.id} className="rounded-sm border border-ivory-300 bg-white p-4 shadow-paper">
                    <div className="font-serif text-[22px] font-semibold text-navy-900">Lớp {c.name}</div>
                    <div className="text-[13px] text-muted">Năm học {c.academicYear}{c.room ? ` · ${c.room}` : ''}</div>
                    {c.teachers.length > 0 && (
                      <ul className="mt-2.5 space-y-1 border-t border-ivory-200 pt-2.5 text-[13px]">
                        {c.teachers.map((t, i) => (
                          <li key={i}>
                            <span className="text-subtle">{t.role === 'HOMEROOM_TEACHER' ? 'Chủ nhiệm' : t.subject}:</span> {t.name}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-muted">Em chưa được xếp vào lớp nào. Hãy báo với thầy/cô.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

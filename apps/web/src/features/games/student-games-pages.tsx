'use client';

import Link from 'next/link';
import { ArrowLeft, Clock, Gamepad2, Play, Radio, Star, Trophy } from 'lucide-react';
import { GAME_TEMPLATE_INFO } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';
import type { StudentGameItem } from '@/types/teaching';
import { useStudentGame, useStudentGames, useSubmitGame } from './api';
import { GameRunner } from './game-runner';
import { useStudentLiveList } from './live-api';
import { COLOR, TEMPLATE_ICON } from './templates';

function GameCard({ g }: { g: StudentGameItem }) {
  const info = GAME_TEMPLATE_INFO[g.template];
  const Icon = TEMPLATE_ICON[g.template];
  const c = COLOR[info.color];
  const left = g.maxAttempts ? Math.max(0, g.maxAttempts - g.attempts) : null;
  return (
    <li>
      <Link href={`/student/games/${g.id}`} className="group flex h-full flex-col overflow-hidden rounded-sm border border-ivory-300 bg-white transition-all hover:-translate-y-0.5 hover:shadow-paper">
        <div className={cn('relative flex items-center gap-3 px-4 py-4 text-white', c.bg)}>
          <div aria-hidden className="absolute inset-0 opacity-15 [background-image:radial-gradient(#fff_1.5px,transparent_1.5px)] [background-size:18px_18px]" />
          <span className="relative grid size-11 shrink-0 place-items-center rounded-xl bg-white/20">
            <Icon aria-hidden className="size-6" />
          </span>
          <div className="relative min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/85">{info.name}</p>
            <p className="truncate font-serif text-[18px] font-semibold">{g.title}</p>
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-2 p-4">
          <div className="flex flex-wrap gap-1.5 text-[12px]">
            <Badge tone="navy">Lớp {g.className}</Badge>
            <Badge>{g.itemCount} mục</Badge>
            {g.closed ? <Badge tone="critical">Đã đóng</Badge> : g.overdue ? <Badge tone="warning">Quá hạn</Badge> : null}
          </div>
          {g.dueAt && (
            <p className="inline-flex items-center gap-1 text-[12.5px] text-muted">
              <Clock aria-hidden className="size-3.5" /> Hạn: {dateTime(g.dueAt)}
            </p>
          )}
          <div className="mt-auto flex items-center justify-between gap-2 pt-2">
            {g.bestScore !== null ? (
              <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-amber-600">
                <Trophy aria-hidden className="size-4" /> Cao nhất: {g.bestScore.toLocaleString('vi-VN')}
              </span>
            ) : (
              <span className="text-[13px] font-medium text-coral-600">Chưa chơi</span>
            )}
            <span className={cn('inline-flex items-center gap-1 text-[13px] font-semibold', c.text)}>
              {left === 0 ? 'Hết lượt' : g.attempts ? 'Chơi tiếp' : 'Chơi ngay'} <Play aria-hidden className="size-3.5 fill-current" />
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}

/** Phòng thi đấu trực tiếp đang mở cho lớp em (tự làm mới vài giây một lần). */
function LiveRooms() {
  const q = useStudentLiveList();
  const rooms = q.data ?? [];
  if (!rooms.length) return null;
  return (
    <section className="mt-6">
      <SectionRule title="Đang thi đấu" aside={`${rooms.length} phòng`} />
      <ul className="grid gap-3 sm:grid-cols-2">
        {rooms.map((r) => {
          const info = GAME_TEMPLATE_INFO[r.template];
          const ended = r.status === 'ENDED';
          return (
            <li key={r.id}>
              <Link
                href={`/student/games/live/${r.id}`}
                className={cn(
                  'group relative flex items-center gap-3 overflow-hidden rounded-sm border-2 p-4 transition-all hover:-translate-y-0.5 hover:shadow-paper',
                  ended ? 'border-ivory-300 bg-white' : 'border-coral-600 bg-coral-100',
                )}
              >
                <span className={cn('relative grid size-12 shrink-0 place-items-center rounded-full text-white', ended ? 'bg-amber-600' : 'bg-coral-600')}>
                  {ended ? <Trophy aria-hidden className="size-6" /> : <Radio aria-hidden className="size-6" />}
                  {!ended && <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-coral-600/40" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn('text-[11.5px] font-bold uppercase tracking-wider', ended ? 'text-amber-600' : 'text-coral-600')}>
                    {r.status === 'LOBBY' ? 'Phòng chờ · vào ngay' : r.status === 'RUNNING' ? 'Đang thi đấu' : 'Đã kết thúc · xem bảng vinh danh'}
                  </p>
                  <p className="truncate font-serif text-[18px] font-semibold text-navy-900">{r.title}</p>
                  <p className="text-[12.5px] text-muted">
                    {info.name} · Lớp {r.className} · {r.players} bạn trong phòng
                  </p>
                </div>
                <span className={cn('shrink-0 text-[13px] font-bold', ended ? 'text-amber-600' : 'text-coral-600')}>{ended ? 'Xem' : 'Vào phòng'} →</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function StudentGamesPage() {
  const q = useStudentGames();
  const todo = (q.data ?? []).filter((g) => g.attempts === 0 && !g.closed);
  const done = (q.data ?? []).filter((g) => g.attempts > 0 || g.closed);
  return (
    <div>
      <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-7 text-ivory-50 sm:px-8">
        <div aria-hidden className="absolute -right-8 -top-10 size-40 rounded-full bg-sun-500/15" />
        <p className="relative text-[12px] font-semibold uppercase tracking-[0.14em] text-sun-500">Học mà chơi</p>
        <h1 className="relative mt-2 font-serif text-[28px] font-semibold leading-9">Trò chơi học tập</h1>
        <p className="relative mt-1.5 max-w-xl text-[14.5px] text-ivory-50/80">Thầy cô giao các trò chơi ôn bài ở đây. Chơi nhiều lần để đạt điểm cao nhất nhé!</p>
      </section>

      <LiveRooms />

      {q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={4} />}
      {q.isSuccess && q.data.length === 0 && (
        <EmptyState className="mt-6" icon={<Gamepad2 aria-hidden />} title="Chưa có trò chơi nào được giao" description="Khi thầy cô giao trò chơi cho lớp em, trò chơi sẽ hiện ở đây." />
      )}
      {todo.length > 0 && (
        <section className="mt-8">
          <SectionRule title="Cần chơi" aside={`${todo.length} trò chơi`} />
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {todo.map((g) => (
              <GameCard key={g.id} g={g} />
            ))}
          </ul>
        </section>
      )}
      {done.length > 0 && (
        <section className="mt-8">
          <SectionRule title="Đã chơi" />
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {done.map((g) => (
              <GameCard key={g.id} g={g} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function StudentPlayPage({ id }: { id: string }) {
  const q = useStudentGame(id);
  const submit = useSubmitGame(id);

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <ListSkeleton rows={6} />;
  const g = q.data;
  const used = g.attempts.length;
  const left = g.maxAttempts ? g.maxAttempts - used : Infinity;
  const best = used ? Math.max(...g.attempts.map((a) => a.autoScore)) : null;
  const reason = g.closed ? 'Trò chơi đã đóng hoặc đã hết hạn.' : left <= 0 ? `Em đã dùng hết ${g.maxAttempts} lượt chơi.` : null;

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/student/games" className={buttonClass('ghost', 'sm', '-ml-3 mb-3')}>
        <ArrowLeft aria-hidden className="size-4" /> Danh sách trò chơi
      </Link>
      <GameRunner
        title={g.title}
        description={g.description}
        template={g.template}
        data={g.data}
        showFeedback={g.showAnswers}
        disabledReason={reason}
        startLabel={used ? 'Chơi lại' : 'Bắt đầu chơi'}
        replayNote={g.maxAttempts ? `Còn ${Math.max(0, left)}/${g.maxAttempts} lượt` : 'Không giới hạn lượt'}
        canReplay={left > 0 && !g.closed}
        grade={async (answers, seconds) => submit.mutateAsync({ answers, durationSeconds: seconds })}
      />
      {used > 0 && (
        <section className="mt-8">
          <SectionRule title="Các lần chơi của em" aside={best !== null ? <span className="inline-flex items-center gap-1 text-amber-600"><Star aria-hidden className="size-3.5 fill-current" /> Cao nhất {best.toLocaleString('vi-VN')}</span> : undefined} />
          <ol className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
            {g.attempts
              .slice()
              .reverse()
              .map((a) => (
                <li key={a.attemptNo} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[14px]">
                  <span>Lần {a.attemptNo}</span>
                  <span className="text-[12.5px] text-muted">{dateTime(a.submittedAt)}</span>
                  <span className="tabular font-serif text-[17px] font-semibold text-navy-900">{a.autoScore.toLocaleString('vi-VN')}</span>
                </li>
              ))}
          </ol>
        </section>
      )}
    </div>
  );
}

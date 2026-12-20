'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Hourglass, Radio, Trophy, WifiOff, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { GAME_TEMPLATE_INFO, type LivePlayer, type LiveState } from '@teacheros/shared';
import { buttonClass } from '@/components/ui/button';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { useSession } from '@/features/auth/session-store';
import { gameKeys } from './api';
import { useLiveReporter, useLiveStream, useServerClock, useStudentLive, type StudentLiveView } from './live-api';
import { LiveReportContext } from './live-progress';
import { Avatar, Countdown, HonorBoard, Leaderboard, TimeChip } from './live-ui';
import { TemplatePlayer } from './players';

export function LivePlayPage({ id }: { id: string }) {
  const qc = useQueryClient();
  const q = useStudentLive(id);
  const report = useLiveReporter(id);
  const myId = useSession((s) => s.user?.studentId) ?? undefined;
  const [live, setLive] = useState<{ state: LiveState; me: LivePlayer | null } | null>(null);
  const [gone, setGone] = useState(false);
  const [localDone, setLocalDone] = useState(false);

  const connected = useLiveStream(q.data && !gone ? `/student/live/${id}/stream` : null, (e) => {
    if (e.t === 'state') setLive({ state: e.state, me: e.me ?? null });
    if (e.t === 'gone') setGone(true);
  });

  const view = q.data;
  const state = live?.state ?? view?.state;
  const me = live ? live.me : (view?.me ?? null);
  const now = useServerClock(state?.serverNow);

  // Trận vừa bắt đầu (cần tải đề) hoặc vừa kết thúc (cần tải kết quả) → hỏi lại máy chủ
  const status = state?.status;
  const needData = status === 'RUNNING' && view && !view.data;
  const needResult = status === 'ENDED' && view && !view.result && !!me;
  const refetch = q.refetch;
  useEffect(() => {
    if (needData || needResult) void refetch();
  }, [needData, needResult, refetch]);
  useEffect(() => {
    if (status === 'ENDED') void qc.invalidateQueries({ queryKey: gameKeys.student });
  }, [status, qc]);

  if (gone || q.isError)
    return (
      <Shell>
        <ErrorState error={gone ? new Error('Phòng thi đấu đã đóng.') : q.error} />
      </Shell>
    );
  if (q.isPending || !view || !state) return <ListSkeleton rows={6} />;

  const info = GAME_TEMPLATE_INFO[state.template];
  const startsAt = state.startsAt ? new Date(state.startsAt).getTime() : 0;
  const endsAt = state.endsAt ? new Date(state.endsAt).getTime() : 0;
  const left = Math.max(0, endsAt - now);
  const counting = state.status === 'RUNNING' && now < startsAt;
  const finished = localDone || !!me?.finished;
  const hideCorrect = state.template === 'MATCHING' || state.template === 'FILL_BLANK';

  return (
    <Shell>
      <header className="mb-4 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-coral-100 px-3 py-1 text-[12.5px] font-bold text-coral-600">
          <Radio aria-hidden className={cn('size-3.5', state.status !== 'ENDED' && 'animate-pulse')} /> Thi đấu trực tiếp · Lớp {state.className}
        </span>
        {!connected && (
          <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-3 py-1 text-[12.5px] font-semibold text-warning">
            <WifiOff aria-hidden className="size-3.5" /> Đang nối lại…
          </span>
        )}
        <h1 className="w-full break-words font-serif text-[22px] font-semibold leading-7 text-navy-900 sm:text-[26px] sm:leading-8">{state.title}</h1>
        <p className="w-full text-[13px] text-muted">
          {info.name} · {state.itemCount} câu · {Math.round(state.durationSeconds / 60) || '<1'} phút
        </p>
      </header>

      {state.status === 'LOBBY' && <Lobby state={state} myId={myId} />}

      {counting && <Countdown ms={startsAt - now} />}

      {state.status === 'RUNNING' && !counting && (
        <>
          {/* Thanh ghim: thời gian + thứ hạng của em */}
          <div className="sticky top-16 z-10 -mx-1 mb-3 flex items-center gap-2 rounded-sm border border-ivory-300 bg-white/95 px-2.5 py-2 shadow-sm backdrop-blur">
            <TimeChip ms={left} total={state.durationSeconds * 1000} />
            {me && (
              <span className="tabular inline-flex items-center gap-1 rounded-full bg-sun-100 px-2.5 py-1 text-[13px] font-bold text-amber-700">
                <Trophy aria-hidden className="size-3.5" /> Hạng {me.rank}/{state.players.length}
              </span>
            )}
            {me && !hideCorrect && (
              <span className="tabular ml-auto text-[13px] font-semibold text-positive">
                {me.correct}/{state.itemCount} đúng
              </span>
            )}
          </div>
          {finished ? (
            <Waiting state={state} me={me} myId={myId} left={left} hideCorrect={hideCorrect} />
          ) : view.data ? (
            <LiveReportContext.Provider value={report}>
              <TemplatePlayer
                template={state.template}
                data={view.data}
                showFeedback={view.showFeedback}
                onFinish={(answers) => {
                  report(answers, true);
                  setLocalDone(true);
                }}
              />
            </LiveReportContext.Provider>
          ) : (
            <ListSkeleton rows={4} />
          )}
        </>
      )}

      {state.status === 'ENDED' && <Ended state={state} view={view} myId={myId} />}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/student/games" className={buttonClass('ghost', 'sm', '-ml-3 mb-3')}>
        <ArrowLeft aria-hidden className="size-4" /> Danh sách trò chơi
      </Link>
      {children}
    </div>
  );
}

function Lobby({ state, myId }: { state: LiveState; myId?: string }) {
  return (
    <div className="space-y-4">
      <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-8 text-center text-ivory-50">
        <div aria-hidden className="absolute -right-10 -top-10 size-40 rounded-full bg-sun-500/15" />
        <Hourglass aria-hidden className="relative mx-auto size-10 animate-pulse text-sun-500" />
        <p className="relative mt-3 font-serif text-[24px] font-semibold">Em đã vào phòng!</p>
        <p className="relative mt-1 text-[15px] text-ivory-50/85">Chờ thầy cô bấm bắt đầu nhé. Trận đấu sẽ tự mở trên máy em.</p>
        <p className="tabular relative mt-4 text-[14px] text-sun-500">
          {state.players.length}/{state.rosterSize} bạn đã sẵn sàng
        </p>
      </section>
      <ul className="flex flex-wrap justify-center gap-2" aria-label="Các bạn trong phòng">
        {state.players.map((p) => (
          <li key={p.studentId} className={cn('animate-pop inline-flex items-center gap-2 rounded-full border bg-white py-1 pl-1 pr-3 text-[13.5px] font-medium', p.studentId === myId ? 'border-sun-500 bg-sun-100' : 'border-ivory-300')}>
            <Avatar p={p} size="sm" />
            {p.fullName}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Waiting({ state, me, myId, left, hideCorrect }: { state: LiveState; me: LivePlayer | null; myId?: string; left: number; hideCorrect: boolean }) {
  return (
    <div className="space-y-4">
      <section className="animate-pop rounded-sm border border-positive/30 bg-positive-soft px-5 py-6 text-center">
        <Check aria-hidden className="mx-auto size-10 rounded-full bg-positive p-2 text-white" />
        <p className="mt-2 font-serif text-[22px] font-semibold text-navy-900">Em đã hoàn thành!</p>
        <p className="text-[14px] text-muted">
          {me && !hideCorrect ? `Đúng ${me.correct}/${state.itemCount} câu · ` : ''}Bảng vinh danh hiện sau {Math.ceil(left / 1000)} giây hoặc khi cả lớp làm xong.
        </p>
      </section>
      <div>
        <h2 className="eyebrow mb-2">Bảng xếp hạng trực tiếp</h2>
        <Leaderboard players={state.players} total={state.itemCount} meId={myId} limit={10} hideCorrect={hideCorrect} />
      </div>
    </div>
  );
}

function Ended({ state, view, myId }: { state: LiveState; view: StudentLiveView; myId?: string }) {
  const r = view.result;
  const me = state.players.find((p) => p.studentId === myId);
  return (
    <div className="space-y-6">
      <HonorBoard state={state} meId={myId} />
      {me && r ? (
        <section className="rounded-sm border border-ivory-300 bg-white p-5 text-center shadow-paper">
          <p className="text-[13px] font-semibold uppercase tracking-wider text-muted">Kết quả của em · hạng {me.rank}</p>
          <p className="mt-1 font-serif text-[44px] font-semibold leading-none text-navy-900">
            {r.score.toLocaleString('vi-VN')}
            <span className="text-[20px] text-subtle">/10</span>
          </p>
          <p className="mt-1 text-[14px] text-muted">
            {r.correct}/{r.total} câu đúng · đã ghi vào lượt chơi của em
          </p>
          {r.showAnswers && r.items.length > 0 && (
            <ol className="mt-4 divide-y divide-ivory-200 rounded-sm border border-ivory-300 text-left">
              {r.items.map((it, i) => (
                <li key={i} className="flex gap-3 px-4 py-2.5 text-[14px]">
                  <span className={cn('grid size-6 shrink-0 place-items-center rounded-full text-white', it.correct ? 'bg-positive' : 'bg-critical')}>
                    {it.correct ? <Check aria-label="Đúng" className="size-3.5" /> : <X aria-label="Sai" className="size-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="break-words">
                      <span className="text-subtle">Đáp án: </span>
                      <b>{it.expected}</b>
                    </div>
                    {!it.correct && (
                      <div className="break-words text-[13px] text-critical">
                        <span className="text-subtle">Em chọn: </span>
                        {it.given}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      ) : (
        !me && <p className="text-center text-[14px] text-muted">Em chưa tham gia trận này.</p>
      )}
    </div>
  );
}


'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Maximize2, Minimize2, Minus, Play, Plus, Radio, RotateCcw, Square, Users, WifiOff, X } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { GAME_TEMPLATE_INFO, type LiveState } from '@teacheros/shared';
import { Button, buttonClass } from '@/components/ui/button';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { gameKeys } from './api';
import { liveKeys, useCreateLive, useLiveAction, useLiveSession, useLiveStream, useServerClock } from './live-api';
import { Avatar, Countdown, HonorBoard, Leaderboard, TimeChip } from './live-ui';

const err = (e: unknown, f: string) => (e instanceof ApiError ? e.message : f);

export function LiveHostPage({ gameId, sessionId }: { gameId: string; sessionId: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const q = useLiveSession(sessionId);
  const act = useLiveAction(sessionId);
  const [gone, setGone] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);

  const connected = useLiveStream(q.data && !gone ? `/live/${sessionId}/stream` : null, (e) => {
    if (e.t === 'state') qc.setQueryData(liveKeys.detail(sessionId), e.state);
    if (e.t === 'gone') setGone(true);
  });
  const s = q.data;
  const now = useServerClock(s?.serverNow);

  // Trận kết thúc → làm mới bảng điểm của trò chơi
  const status = s?.status;
  useEffect(() => {
    if (status === 'ENDED') void qc.invalidateQueries({ queryKey: gameKeys.all });
  }, [status, qc]);

  useEffect(() => {
    const onFs = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void box.current?.requestFullscreen?.().catch(() => undefined);
  };

  if (q.isError || gone)
    return (
      <div className="space-y-4">
        <ErrorState error={gone ? new Error('Phòng chơi đã đóng.') : q.error} />
        <Link href={`/teacher/games/${gameId}`} className={buttonClass('secondary')}>
          <ArrowLeft aria-hidden className="size-4" /> Về trò chơi
        </Link>
      </div>
    );
  if (q.isPending || !s) return <ListSkeleton rows={6} />;

  const info = GAME_TEMPLATE_INFO[s.template];
  const startsAt = s.startsAt ? new Date(s.startsAt).getTime() : 0;
  const endsAt = s.endsAt ? new Date(s.endsAt).getTime() : 0;
  const counting = s.status === 'RUNNING' && now < startsAt;
  const left = Math.max(0, endsAt - now);
  const done = s.players.filter((p) => p.finished).length;
  const hideCorrect = s.template === 'MATCHING' || s.template === 'FILL_BLANK';

  const run = async (fn: () => Promise<unknown>, fail: string) => {
    try {
      await fn();
    } catch (e) {
      toast.error(err(e, fail));
    }
  };

  return (
    <div ref={box} className={cn('min-w-0', full && 'overflow-y-auto bg-ivory-50 p-4 sm:p-8')}>
      {/* Đầu trang */}
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/teacher/games/${gameId}`} className={buttonClass('ghost', 'sm', '-ml-3')}>
          <ArrowLeft aria-hidden className="size-4" /> Trò chơi
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-coral-100 px-3 py-1 text-[12.5px] font-bold text-coral-600">
          <Radio aria-hidden className={cn('size-3.5', s.status !== 'ENDED' && 'animate-pulse')} /> {s.status === 'LOBBY' ? 'Phòng chờ' : s.status === 'RUNNING' ? 'Đang thi đấu' : 'Đã kết thúc'}
        </span>
        {!connected && (
          <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-3 py-1 text-[12.5px] font-semibold text-warning">
            <WifiOff aria-hidden className="size-3.5" /> Đang nối lại…
          </span>
        )}
        <Button variant="ghost" size="sm" className="ml-auto" onClick={toggleFull}>
          {full ? <Minimize2 aria-hidden className="size-4" /> : <Maximize2 aria-hidden className="size-4" />} {full ? 'Thu nhỏ' : 'Toàn màn hình'}
        </Button>
      </div>

      <header className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">
            {info.name} · Lớp {s.className} · {s.itemCount} câu
          </p>
          <h1 className="break-words font-serif text-[26px] font-semibold leading-8 text-navy-900 sm:text-[32px] sm:leading-10">{s.title}</h1>
        </div>
        {s.status === 'RUNNING' && !counting && <TimeChip ms={left} total={s.durationSeconds * 1000} big />}
      </header>

      {/* Phòng chờ */}
      {s.status === 'LOBBY' && (
        <div className="mt-5 space-y-5">
          <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-6 text-ivory-50 sm:px-8">
            <div aria-hidden className="absolute -right-10 -top-12 size-44 rounded-full bg-sun-500/15" />
            <p className="relative text-[13px] font-semibold uppercase tracking-[0.16em] text-sun-500">Mời các em vào phòng</p>
            <p className="relative mt-2 max-w-2xl text-[16px] leading-7 text-ivory-50/90 sm:text-[18px]">
              Đăng nhập → <b>Trò chơi học tập</b> → bấm thẻ <b className="text-sun-500">Đang thi đấu</b>. Các em cũng nhận được thông báo.
            </p>
            <div className="relative mt-4 flex flex-wrap items-center gap-3">
              <span className="tabular font-serif text-[44px] font-bold leading-none">{s.players.length}</span>
              <span className="text-[15px] text-ivory-50/80">/ {s.rosterSize} em đã vào</span>
            </div>
          </section>

          {s.players.length > 0 ? (
            <ul className="flex flex-wrap gap-2" aria-label="Học sinh đã vào phòng">
              {s.players.map((p) => (
                <li key={p.studentId} className={cn('animate-pop inline-flex items-center gap-2 rounded-full border bg-white py-1 pl-1 pr-3 text-[14px] font-medium', p.online ? 'border-ivory-300' : 'border-dashed border-ivory-300 opacity-60')}>
                  <Avatar p={p} size="sm" />
                  {p.fullName}
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2 rounded-sm border border-dashed border-ivory-300 bg-white px-4 py-6 text-[14px] text-muted">
              <Users aria-hidden className="size-5" /> Đang chờ học sinh vào phòng…
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => run(() => act.start.mutateAsync(), 'Không bắt đầu được')} loading={act.start.isPending} disabled={!s.players.length} className="h-12 bg-coral-600 px-6 text-[16px] hover:bg-coral-600/90">
              <Play aria-hidden className="size-5 fill-current" /> Bắt đầu ({Math.round(s.durationSeconds / 60) || '<1'} phút)
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                run(async () => {
                  await act.end.mutateAsync();
                  router.push(`/teacher/games/${gameId}`);
                }, 'Không huỷ được')
              }
            >
              <X aria-hidden className="size-4" /> Huỷ phòng
            </Button>
          </div>
        </div>
      )}

      {/* Đếm ngược */}
      {counting && (
        <div className="mt-5">
          <Countdown ms={startsAt - now} />
        </div>
      )}

      {/* Đang chơi */}
      {s.status === 'RUNNING' && !counting && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
            <span className="tabular inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-semibold text-navy-900 shadow-sm">
              <Users aria-hidden className="size-4" /> {s.players.length} em đang thi
            </span>
            <span className="tabular inline-flex items-center gap-1.5 rounded-full bg-positive-soft px-3 py-1.5 font-semibold text-positive">
              <Check aria-hidden className="size-4" /> {done} em đã xong
            </span>
            <div className="ml-auto flex flex-wrap gap-1.5">
              <Button variant="secondary" size="sm" onClick={() => run(() => act.extend.mutateAsync(-60), 'Không đổi được thời gian')} disabled={left < 65_000}>
                <Minus aria-hidden className="size-3.5" /> 1 phút
              </Button>
              <Button variant="secondary" size="sm" onClick={() => run(() => act.extend.mutateAsync(60), 'Không đổi được thời gian')}>
                <Plus aria-hidden className="size-3.5" /> 1 phút
              </Button>
              <Button variant="danger" size="sm" loading={act.end.isPending} onClick={() => confirm('Kết thúc trận đấu ngay và công bố bảng vinh danh?') && run(() => act.end.mutateAsync(), 'Không kết thúc được')}>
                <Square aria-hidden className="size-3.5 fill-current" /> Kết thúc
              </Button>
            </div>
          </div>
          <Leaderboard players={s.players} total={s.itemCount} hideCorrect={hideCorrect} />
          {hideCorrect && <p className="text-[12.5px] text-muted">Trò này nộp cả bài một lần: số câu đúng của mỗi em hiện khi em bấm “Nộp bài”.</p>}
        </div>
      )}

      {/* Kết thúc */}
      {s.status === 'ENDED' && (
        <div className="mt-5 space-y-5">
          <HonorBoard state={s} />
          <div className="flex flex-wrap items-center gap-2">
            <SavedNote state={s} />
            <div className="ml-auto flex flex-wrap gap-2">
              <ReplayButton gameId={gameId} state={s} />
              <Link href={`/teacher/games/${gameId}?tab=results`} className={buttonClass('secondary')}>
                Xem bảng điểm
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SavedNote({ state }: { state: LiveState }) {
  if (!state.players.some((p) => p.answered > 0)) return <span className="text-[13px] text-muted">Không có bài làm nào để ghi.</span>;
  return state.saved ? (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-positive">
      <Check aria-hidden className="size-4" /> Đã ghi kết quả vào bảng điểm trò chơi
    </span>
  ) : (
    <span className="text-[13px] text-warning">Đang ghi kết quả…</span>
  );
}

/** Mở ngay một trận mới cùng lớp, cùng thời lượng. */
function ReplayButton({ gameId, state }: { gameId: string; state: LiveState }) {
  const router = useRouter();
  const create = useCreateLive();
  return (
    <Button
      loading={create.isPending}
      className="bg-coral-600 hover:bg-coral-600/90"
      onClick={async () => {
        try {
          const n = await create.mutateAsync({ gameId, classId: state.classId, durationSeconds: state.durationSeconds });
          router.push(`/teacher/games/${gameId}/live/${n.id}`);
        } catch (e) {
          toast.error(err(e, 'Không mở được phòng mới'));
        }
      }}
    >
      <RotateCcw aria-hidden className="size-4" /> Thi đấu trận mới
    </Button>
  );
}

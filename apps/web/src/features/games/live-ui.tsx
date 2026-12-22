'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Crown, Flame, Medal, Radio, Timer, Trophy, Users, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { isLiveTemplate, LIVE_DURATIONS, LIVE_MAX_SECONDS, LIVE_MIN_SECONDS, type LivePlayer, type LiveState } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useClasses } from '@/features/classes/api';
import type { GameDetail } from '@/types/teaching';
import { useCreateLive, useLiveSessions } from './live-api';

/** 125 giây → "2:05" */
export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const AVATAR = ['bg-sky-600', 'bg-coral-600', 'bg-leaf-600', 'bg-grape-600', 'bg-amber-600', 'bg-teal-600', 'bg-rose-600'];
const initials = (name: string) => {
  const w = name.trim().split(/\s+/);
  return (w.length > 1 ? w[w.length - 2][0] + w[w.length - 1][0] : (w[0]?.slice(0, 2) ?? '?')).toUpperCase();
};
const hue = (id: string) => AVATAR[[...id].reduce((t, c) => t + c.charCodeAt(0), 0) % AVATAR.length];
/** Tên gọi: hai chữ cuối ("Nguyễn Văn An" → "Văn An") cho gọn trên màn chiếu */
export const shortName = (name: string) => name.trim().split(/\s+/).slice(-2).join(' ');

export function Avatar({ p, size = 'md' }: { p: Pick<LivePlayer, 'studentId' | 'fullName'>; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-bold text-white',
        hue(p.studentId),
        size === 'sm' ? 'size-7 text-[11px]' : size === 'lg' ? 'size-16 text-[22px] ring-4 ring-white' : 'size-9 text-[13px]',
      )}
    >
      {initials(p.fullName)}
    </span>
  );
}

const fmtSec = (s: number | null) => (s === null ? '' : s < 60 ? `${s.toFixed(1).replace('.', ',')} giây` : `${Math.floor(s / 60)} phút ${Math.round(s % 60)} giây`);

// ───────────────────────── Bảng xếp hạng chạy trực tiếp ─────────────────────────

const ROW = 56;

/** Hàng trượt lên/xuống mượt khi đổi hạng (mỗi hàng đặt theo `top`, có transition). */
export function Leaderboard({ players, total, meId, limit, hideCorrect }: { players: LivePlayer[]; total: number; meId?: string; limit?: number; hideCorrect?: boolean }) {
  const shown = limit ? players.slice(0, limit) : players;
  const me = meId ? players.find((p) => p.studentId === meId) : undefined;
  const meHidden = me && !shown.includes(me);
  if (!players.length) return <p className="rounded-sm border border-dashed border-ivory-300 bg-white px-4 py-8 text-center text-[14px] text-muted">Chưa có ai vào phòng.</p>;
  return (
    <div>
      <ol className="relative" style={{ height: shown.length * ROW }} aria-label="Bảng xếp hạng">
        {shown.map((p, i) => {
          const pct = total ? (p.answered / total) * 100 : 0;
          return (
            <li
              key={p.studentId}
              className="absolute inset-x-0 transition-[top] duration-500 ease-out"
              style={{ top: i * ROW, height: ROW - 6 }}
            >
              <div
                className={cn(
                  'flex h-full items-center gap-2.5 rounded-sm border bg-white px-2.5 shadow-sm sm:gap-3 sm:px-3',
                  p.studentId === meId ? 'border-sun-500 bg-sun-100 ring-2 ring-sun-500/50' : 'border-ivory-300',
                  p.rank === 1 && p.correct > 0 && 'border-amber-600/50',
                )}
              >
                <RankBadge rank={p.rank} active={p.correct > 0} />
                <Avatar p={p} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-[14px] font-semibold text-navy-900">
                    <span className="truncate">{p.fullName}</span>
                    {p.finished && <Check aria-label="Đã xong" className="size-4 shrink-0 rounded-full bg-positive p-0.5 text-white" />}
                    {!p.online && !p.finished && <WifiOff aria-label="Mất kết nối" className="size-3.5 shrink-0 text-subtle" />}
                  </p>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ivory-200" aria-hidden>
                    <div className="h-full rounded-full bg-gradient-to-r from-sky-600 to-grape-600 transition-[width] duration-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="tabular font-serif text-[18px] font-semibold leading-5 text-navy-900">
                    {hideCorrect && !p.finished ? `${p.answered}/${total}` : p.correct}
                    {!(hideCorrect && !p.finished) && <span className="text-[12px] text-subtle">/{total}</span>}
                  </p>
                  <p className="text-[11px] text-muted">{hideCorrect && !p.finished ? 'đã làm' : 'câu đúng'}</p>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {meHidden && (
        <p className="mt-1 rounded-sm border border-sun-500 bg-sun-100 px-3 py-2 text-[13.5px] font-semibold text-navy-900">
          Em đang hạng {me.rank} · {me.correct}/{total} câu đúng
        </p>
      )}
    </div>
  );
}

function RankBadge({ rank, active }: { rank: number; active: boolean }) {
  const medal = active && rank <= 3 ? ['bg-sun-500 text-navy-950', 'bg-[#c9ced6] text-navy-900', 'bg-[#d79a62] text-white'][rank - 1] : null;
  return <span className={cn('tabular grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold', medal ?? 'bg-ivory-100 text-muted')}>{rank}</span>;
}

// ───────────────────────── Bảng vinh danh ─────────────────────────

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        left: Math.random() * 100,
        dx: (Math.random() - 0.5) * 220,
        dur: 2.6 + Math.random() * 2.4,
        delay: Math.random() * 1.6,
        color: ['#f2b632', '#d2593b', '#2f8f5b', '#2563eb', '#7552b3', '#db2777', '#0d9488'][i % 7],
        w: 6 + Math.random() * 6,
        round: Math.random() < 0.3,
      })),
    [],
  );
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="animate-confetti absolute top-0 block"
          style={
            {
              left: `${p.left}%`,
              width: p.w,
              height: p.round ? p.w : p.w * 1.6,
              background: p.color,
              borderRadius: p.round ? '999px' : '2px',
              '--dx': `${p.dx}px`,
              '--dur': `${p.dur}s`,
              '--delay': `${p.delay}s`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

const PODIUM = [
  { place: 2, h: 'h-28 sm:h-36', bar: 'from-[#e3e6ea] to-[#b8bec8]', text: 'text-navy-900', delay: '0.35s' },
  { place: 1, h: 'h-36 sm:h-48', bar: 'from-sun-500 to-amber-600', text: 'text-navy-950', delay: '0.7s' },
  { place: 3, h: 'h-20 sm:h-28', bar: 'from-[#e8b88c] to-[#b9783f]', text: 'text-white', delay: '0s' },
];

export function HonorBoard({ state, meId }: { state: LiveState; meId?: string }) {
  const ranked = state.players.filter((p) => p.answered > 0 || p.correct > 0);
  const top = ranked.filter((p) => p.correct > 0).slice(0, 3);
  const rest = ranked.filter((p) => !top.includes(p));
  const avg = ranked.length ? ranked.reduce((t, p) => t + p.score, 0) / ranked.length : null;
  const fastest = ranked.filter((p) => p.finished && p.correct === p.total && p.reachedSec !== null).sort((a, b) => (a.reachedSec ?? 0) - (b.reachedSec ?? 0))[0];
  const total = state.itemCount;

  return (
    <div className="space-y-6">
      {top.length > 0 && <Confetti />}
      <section className="chalkboard relative overflow-hidden rounded-sm px-4 pb-0 pt-6 text-ivory-50 sm:px-8">
        <div aria-hidden className="absolute -left-10 -top-10 size-44 rounded-full bg-sun-500/15" />
        <div aria-hidden className="absolute -right-8 bottom-10 size-32 rounded-full bg-coral-600/15" />
        <p className="relative text-center text-[12px] font-semibold uppercase tracking-[0.18em] text-sun-500">Bảng vinh danh · Lớp {state.className}</p>
        <h2 className="relative mt-1 text-center font-serif text-[24px] font-semibold leading-8 sm:text-[32px] sm:leading-10">{state.title}</h2>
        {top.length === 0 ? (
          <p className="relative py-10 text-center text-[15px] text-ivory-50/80">Chưa có bạn nào trả lời đúng câu nào. Cùng ôn lại và thử trận sau nhé!</p>
        ) : (
          <div className="relative mx-auto mt-6 grid max-w-2xl grid-cols-3 items-end gap-2 sm:gap-4">
            {PODIUM.map((slot) => {
              const p = top[slot.place - 1];
              return (
                <div key={slot.place} className="flex min-w-0 flex-col items-center">
                  {p ? (
                    <>
                      <div className="animate-pop flex min-w-0 flex-col items-center" style={{ animationDelay: `calc(${slot.delay} + 0.5s)` }}>
                        {slot.place === 1 && <Crown aria-hidden className="mb-1 size-8 fill-sun-500 text-sun-500" />}
                        <Avatar p={p} size="lg" />
                        <p className={cn('mt-2 w-full truncate text-center text-[14px] font-semibold sm:text-[16px]', p.studentId === meId && 'text-sun-500')}>{shortName(p.fullName)}</p>
                        <p className="tabular text-[12.5px] font-semibold text-ivory-50/90">
                          {p.correct}/{total} đúng
                        </p>
                        {p.reachedSec !== null && <p className="tabular text-[11.5px] text-ivory-50/70">{fmtSec(p.reachedSec)}</p>}
                      </div>
                      <div className={cn('animate-rise mt-2 flex w-full items-start justify-center rounded-t-md bg-gradient-to-b pt-2 shadow-lg', slot.h, slot.bar)} style={{ '--delay': slot.delay } as React.CSSProperties}>
                        <span className={cn('font-serif text-[34px] font-bold sm:text-[44px]', slot.text)}>{slot.place}</span>
                      </div>
                    </>
                  ) : (
                    <div className={cn('w-full rounded-t-md bg-white/10', slot.h)} />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat icon={<Users aria-hidden className="size-4" />} label="Bạn tham gia" value={`${ranked.length}/${state.rosterSize}`} />
        <Stat icon={<Trophy aria-hidden className="size-4" />} label="Điểm trung bình" value={avg === null ? '—' : avg.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} />
        <Stat icon={<Flame aria-hidden className="size-4" />} label="Đúng hết nhanh nhất" value={fastest ? `${shortName(fastest.fullName)} · ${fmtSec(fastest.reachedSec)}` : '—'} />
      </div>

      {rest.length > 0 && (
        <section>
          <h3 className="eyebrow mb-2 flex items-center gap-1.5">
            <Medal aria-hidden className="size-4" /> Các bạn còn lại
          </h3>
          <ol className="divide-y divide-ivory-200 overflow-hidden rounded-sm border border-ivory-300 bg-white">
            {rest.map((p) => (
              <li key={p.studentId} className={cn('flex items-center gap-3 px-3 py-2.5 text-[14px]', p.studentId === meId && 'bg-sun-100')}>
                <span className="tabular w-7 text-center font-bold text-muted">{p.rank}</span>
                <Avatar p={p} size="sm" />
                <span className="min-w-0 flex-1 truncate font-medium">{p.fullName}</span>
                <span className="tabular shrink-0 text-muted">
                  {p.correct}/{total} đúng
                </span>
                <span className="tabular w-12 shrink-0 text-right font-serif text-[16px] font-semibold text-navy-900">{p.score.toLocaleString('vi-VN')}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-sm border border-ivory-300 bg-white p-4">
      <p className="flex items-center gap-1.5 text-[12px] text-muted">
        {icon} {label}
      </p>
      <p className="mt-1 truncate font-serif text-[20px] font-semibold text-navy-900">{value}</p>
    </div>
  );
}

// ───────────────────────── Đếm ngược & đồng hồ ─────────────────────────

/** Màn hình đếm 3-2-1 trước khi vào trận. */
export function Countdown({ ms }: { ms: number }) {
  const n = Math.max(1, Math.ceil(ms / 1000));
  return (
    <div className="chalkboard grid min-h-[60vh] place-items-center rounded-sm text-ivory-50" role="status" aria-live="assertive">
      <div className="text-center">
        <p className="text-[14px] font-semibold uppercase tracking-[0.2em] text-sun-500">Chuẩn bị</p>
        <p key={n} className="animate-count font-serif text-[120px] font-bold leading-none sm:text-[160px]">
          {n}
        </p>
      </div>
    </div>
  );
}

export function TimeChip({ ms, total, big }: { ms: number; total: number; big?: boolean }) {
  const low = ms <= Math.min(30_000, total * 0.2);
  return (
    <span
      className={cn(
        'tabular inline-flex items-center gap-1.5 rounded-full font-bold',
        big ? 'px-4 py-2 font-serif text-[30px] sm:text-[40px]' : 'px-3 py-1 text-[15px]',
        low ? 'animate-pulse bg-critical text-white' : 'bg-navy-900 text-ivory-50',
      )}
      aria-label={`Còn ${clock(ms)}`}
    >
      <Timer aria-hidden className={big ? 'size-7' : 'size-4'} /> {clock(ms)}
    </span>
  );
}

// ───────────────────────── Mở phòng (trang chi tiết trò chơi) ─────────────────────────

export function LiveLaunchButton({ game }: { game: GameDetail }) {
  const [open, setOpen] = useState(false);
  if (!isLiveTemplate(game.template)) return null;
  return (
    <>
      <Button onClick={() => setOpen(true)} className="bg-coral-600 hover:bg-coral-600/90">
        <Radio aria-hidden className="size-4" /> Thi đấu trực tiếp
      </Button>
      {open && <LiveLaunchDialog game={game} onClose={() => setOpen(false)} />}
    </>
  );
}

export function LiveLaunchDialog({ game, classId: startClass = '', onClose }: { game: { id: string; classes: { id: string }[] }; /** Lớp chọn sẵn */ classId?: string; onClose: () => void }) {
  const router = useRouter();
  const classes = useClasses();
  const sessions = useLiveSessions(game.id);
  const create = useCreateLive();
  const assigned = new Set(game.classes.map((c) => c.id));
  const options = (classes.data?.items ?? []).filter((c) => c.academicYear.isCurrent || assigned.has(c.id)).sort((a, b) => Number(assigned.has(b.id)) - Number(assigned.has(a.id)) || a.name.localeCompare(b.name, 'vi'));
  const [classId, setClassId] = useState(startClass);
  const [minutes, setMinutes] = useState(5);
  const chosen = classId || options[0]?.id || '';
  const active = (sessions.data ?? []).filter((s) => s.status !== 'ENDED');
  const seconds = Math.round(minutes * 60);
  const valid = seconds >= LIVE_MIN_SECONDS && seconds <= LIVE_MAX_SECONDS;

  const open = async () => {
    try {
      const s = await create.mutateAsync({ gameId: game.id, classId: chosen, durationSeconds: seconds });
      router.push(`/teacher/games/${game.id}/live/${s.id}`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Không mở được phòng');
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Thi đấu trực tiếp"
      description="Cả lớp cùng chơi một lúc, bảng xếp hạng cập nhật ngay khi các em trả lời. Hết giờ sẽ hiện bảng vinh danh."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Huỷ
          </Button>
          <Button onClick={open} loading={create.isPending} disabled={!chosen || !valid} className="bg-coral-600 hover:bg-coral-600/90">
            <Radio aria-hidden className="size-4" /> Mở phòng chờ
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {active.length > 0 && (
          <div className="rounded-sm border border-coral-600/30 bg-coral-100 p-3">
            <p className="text-[13px] font-semibold text-coral-600">Phòng đang mở</p>
            <ul className="mt-2 space-y-1.5">
              {active.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 text-[14px]">
                  <span className="min-w-0 truncate">
                    Lớp {s.className} · {s.status === 'LOBBY' ? 'đang chờ' : 'đang chơi'} · {s.players.length} em
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => router.push(`/teacher/games/${game.id}/live/${s.id}`)}>
                    Vào lại
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-ink">Lớp thi đấu</p>
          {classes.isPending ? (
            <p className="text-[13px] text-muted">Đang tải lớp…</p>
          ) : options.length === 0 ? (
            <p className="text-[13px] text-critical">Thầy cô chưa có lớp nào.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Lớp thi đấu">
              {options.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={chosen === c.id}
                  onClick={() => setClassId(c.id)}
                  className={cn('h-9 rounded-full border px-4 text-[13.5px] font-medium', chosen === c.id ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 bg-white hover:border-navy-300')}
                >
                  {c.name} <span className="opacity-70">· {c.studentCount} HS</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-ink">Thời gian trận đấu</p>
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Thời gian">
            {LIVE_DURATIONS.map((d) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={seconds === d}
                onClick={() => setMinutes(d / 60)}
                className={cn('h-9 rounded-full border px-3.5 text-[13.5px] font-medium', seconds === d ? 'border-coral-600 bg-coral-600 text-white' : 'border-ivory-300 bg-white hover:border-coral-600/50')}
              >
                {d / 60} phút
              </button>
            ))}
            <label className="ml-1 inline-flex items-center gap-1.5 text-[13px] text-muted">
              Khác:
              <input
                type="number"
                min={1}
                max={60}
                step={0.5}
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
                className="h-9 w-20 rounded-sm border border-ivory-300 bg-white px-2 text-[14px] text-ink focus:border-navy-600 focus:outline-none"
              />
              phút
            </label>
          </div>
          {!valid && <p className="mt-1 text-[12.5px] text-critical">Thời gian từ 0,5 đến 60 phút.</p>}
        </div>

        <ul className="space-y-1 rounded-sm bg-ivory-100 px-4 py-3 text-[13px] text-muted">
          <li>• Học sinh lớp được báo ngay; các em vào mục “Trò chơi học tập” → thẻ “Đang thi đấu”.</li>
          <li>• Thầy cô bấm “Bắt đầu” khi đủ người. Ai làm xong hết thì chờ bảng vinh danh.</li>
          <li>• Xếp hạng: nhiều câu đúng hơn đứng trên; bằng nhau thì ai đạt sớm hơn đứng trên.</li>
          <li>• Kết quả được ghi thành một lượt chơi trong bảng điểm của trò chơi.</li>
        </ul>
      </div>
    </Dialog>
  );
}

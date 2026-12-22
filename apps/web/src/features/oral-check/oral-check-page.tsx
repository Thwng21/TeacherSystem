'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { ArrowLeft, Check, Maximize2, Minimize2, RotateCcw, Shuffle, Timer, UserRoundX, Volume2, VolumeX, X, ZoomIn, ZoomOut } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useClasses } from '@/features/classes/api';
import { cn } from '@/lib/cn';
import { useOralCheck, useSaveOralScore, type OralStudent } from './api';
import { Cards, Confetti, GAMES, Lights, sfx, Slot, Wheel, type GameKey, type GameProps } from './games';
import { Balloons, Dice, DuckRace, Fishing } from './games-more';
import { Claw, Darts, Eggs, Frog, Gacha, HotPotato, Moles, Rockets, Spotlight, Train } from './games-extra';

const GAME_VIEWS: Record<Exclude<GameKey, 'cards'>, ComponentType<GameProps>> = {
  wheel: Wheel,
  duck: DuckRace,
  balloons: Balloons,
  fishing: Fishing,
  dice: Dice,
  lights: Lights,
  slot: Slot,
  rockets: Rockets,
  darts: Darts,
  gacha: Gacha,
  frog: Frog,
  eggs: Eggs,
  bomb: HotPotato,
  claw: Claw,
  moles: Moles,
  spotlight: Spotlight,
  train: Train,
};

const ZOOMS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2];
const DURATIONS = [3, 4, 5, 6, 8, 10, 12, 15, 20, 30];

const today = () => new Date().toLocaleDateString('sv-SE');
const QUICK_SCORES = [10, 9, 8, 7, 6, 5, 4, 3];
const COMMENTS = ['Thuộc bài, trả lời chính xác', 'Trả lời đúng, diễn đạt rõ ràng', 'Hiểu bài nhưng còn lúng túng', 'Cần học bài kỹ hơn', 'Chưa thuộc bài'];
const scoreColor = (v: number) => (v >= 8 ? 'bg-leaf-600' : v >= 6.5 ? 'bg-sky-600' : v >= 5 ? 'bg-sun-500 !text-navy-950' : 'bg-coral-600');

/** Danh sách đã gọi trong ngày, lưu trên máy để tải lại trang không mất. */
function useLocalList(key: string) {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    try {
      setList(JSON.parse(localStorage.getItem(key) ?? '[]'));
    } catch {
      setList([]);
    }
  }, [key]);
  const save = useCallback(
    (next: string[]) => {
      setList(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* bộ nhớ đầy — bỏ qua */
      }
    },
    [key],
  );
  return [list, save] as const;
}

export function OralCheckPage() {
  const params = useSearchParams();
  const classes = useClasses();
  const list = (classes.data?.items ?? []).filter((c) => c.academicYear.isCurrent);
  const [picked, setPicked] = useState<string | null>(params.get('classId'));
  const classId = picked ?? list[0]?.id ?? null;
  const [date, setDate] = useState(params.get('date') ?? today());
  const lesson = params.get('lesson');
  const entry = params.get('entry');
  const q = useOralCheck(classId, date);
  const save = useSaveOralScore(classId ?? '', date);

  const [game, setGame] = useState<GameKey>('wheel');
  useEffect(() => {
    const g = localStorage.getItem('oral-game');
    if (GAMES.some((x) => x.key === g)) setGame(g as GameKey);
  }, []);
  const [sound, setSound] = useState(true);
  const [skipAbsent, setSkipAbsent] = useState(true);
  const [skipCalled, setSkipCalled] = useState(true);
  const [onlyNoScore, setOnlyNoScore] = useState(false);
  const [called, setCalled] = useLocalList(`oral:${classId}:${date}`);
  const [away, setAway] = useLocalList(`oral-away:${classId}:${date}`);

  const [run, setRun] = useState<{ winner: OralStudent; nonce: number } | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [deal, setDeal] = useState(1);
  const [chosen, setChosen] = useState<OralStudent | null>(null);
  const [burst, setBurst] = useState(0);

  // Phóng to / thu nhỏ khung trò chơi (nhớ trên máy)
  const [zoom, setZoomState] = useState(1);
  useEffect(() => {
    const z = Number(localStorage.getItem('oral-zoom'));
    if (ZOOMS.includes(z)) setZoomState(z);
  }, []);
  const setZoom = (z: number) => {
    setZoomState(z);
    try {
      localStorage.setItem('oral-zoom', String(z));
    } catch {
      /* bỏ qua */
    }
  };
  const zi = ZOOMS.indexOf(zoom);

  // Thời gian chạy hiệu ứng của trò chơi (giây), nhớ trên máy
  const [duration, setDurationState] = useState(6);
  useEffect(() => {
    const d = Number(localStorage.getItem('oral-duration'));
    if (DURATIONS.includes(d)) setDurationState(d);
  }, []);
  const setDuration = (d: number) => {
    setDurationState(d);
    try {
      localStorage.setItem('oral-duration', String(d));
    } catch {
      /* bỏ qua */
    }
  };

  const stage = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === stage.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  const students = useMemo(() => q.data?.students ?? [], [q.data]);
  const pool = useMemo(
    () =>
      students.filter(
        (s) => !(skipAbsent && (s.absentToday || away.includes(s.studentId))) && !(skipCalled && called.includes(s.studentId)) && !(onlyNoScore && s.score !== null),
      ),
    [students, skipAbsent, skipCalled, onlyNoScore, called, away],
  );
  // Danh sách hiển thị trên vòng quay chỉ đổi khi không quay, để bánh xe không "nhảy"
  const [shown, setShown] = useState<OralStudent[]>([]);
  useEffect(() => {
    if (!spinning) setShown(pool);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool]);

  const spin = () => {
    if (spinning || !shown.length) return;
    const winner = shown[Math.floor(Math.random() * shown.length)];
    setSpinning(true);
    setRun({ winner, nonce: Date.now() });
  };

  const reveal = (s: OralStudent) => {
    setSpinning(false);
    setChosen(s);
    setBurst(Date.now());
    sfx.win(sound);
  };

  const call = (s: OralStudent) => {
    if (!called.includes(s.studentId)) setCalled([...called, s.studentId]);
  };

  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stage.current?.requestFullscreen();
    } catch {
      toast.error('Trình duyệt không cho phép toàn màn hình');
    }
  };

  const calledCount = students.filter((s) => called.includes(s.studentId)).length;
  const scored = students.filter((s) => s.score !== null).length;

  return (
    <div>
      <div ref={stage} className={cn('chalkboard relative overflow-hidden rounded-2xl text-white', full ? 'flex h-dvh flex-col overflow-y-auto rounded-none p-4 sm:p-6' : 'p-4 sm:p-6')}>
        {/* Thanh điều khiển */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-auto min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-sun-500">
              <Link href="/teacher/assignments" className="hover:underline">
                Bài tập và kiểm tra
              </Link>{' '}
              · Kiểm tra bài cũ
            </p>
            <h1 className="truncate font-serif text-[24px] font-semibold sm:text-[30px]">
              {q.data ? `Lớp ${q.data.class.name}` : 'Kiểm tra bài cũ'} <span aria-hidden>✨</span>
            </h1>
            {lesson && <p className="truncate text-[13px] text-white/70">Tiết: {lesson}</p>}
            {entry && (
              <Link href={`/teacher/lesson/${entry}`} className="mt-1 inline-flex h-8 items-center gap-1.5 rounded-xs bg-sun-500 px-3 text-[13px] font-semibold text-navy-950">
                <ArrowLeft aria-hidden className="size-4" /> Về tiết dạy
              </Link>
            )}
          </div>
          <Select aria-label="Chọn lớp" className="h-9 w-36 !border-white/20 !bg-white/10 !text-white [&>option]:text-ink" value={classId ?? ''} onChange={(e) => setPicked(e.target.value)} disabled={spinning}>
            {list.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Input aria-label="Ngày" type="date" className="h-9 w-40 !border-white/20 !bg-white/10 !text-white [color-scheme:dark]" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} disabled={spinning} />
          <button type="button" onClick={() => setSound(!sound)} className="grid size-9 place-items-center rounded-sm bg-white/10 hover:bg-white/20" aria-label={sound ? 'Tắt âm thanh' : 'Bật âm thanh'} title={sound ? 'Tắt âm thanh' : 'Bật âm thanh'}>
            {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          </button>
          <div className="flex h-9 items-center rounded-sm bg-white/10" role="group" aria-label="Cỡ trò chơi">
            <button type="button" onClick={() => setZoom(ZOOMS[Math.max(0, zi - 1)])} disabled={zi <= 0} className="grid h-9 w-9 place-items-center rounded-l-sm hover:bg-white/20 disabled:opacity-40" aria-label="Thu nhỏ trò chơi" title="Thu nhỏ">
              <ZoomOut className="size-4" />
            </button>
            <button type="button" onClick={() => setZoom(1)} className="h-9 min-w-[52px] px-1 text-[12.5px] font-semibold tabular hover:bg-white/20" title="Về cỡ chuẩn (100%)">
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, zi + 1)])} disabled={zi >= ZOOMS.length - 1} className="grid h-9 w-9 place-items-center rounded-r-sm hover:bg-white/20 disabled:opacity-40" aria-label="Phóng to trò chơi" title="Phóng to">
              <ZoomIn className="size-4" />
            </button>
          </div>
          <button type="button" onClick={toggleFull} className="grid size-9 place-items-center rounded-sm bg-white/10 hover:bg-white/20" aria-label="Toàn màn hình" title="Trình chiếu toàn màn hình">
            {full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
        </div>

        {/* Chọn trò chơi */}
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
          <label htmlFor="oral-game" className="text-[13px] font-semibold text-sun-500">
            Trò chơi
          </label>
          <select
            id="oral-game"
            value={game}
            disabled={spinning}
            onChange={(e) => {
              // Bỏ lượt quay cũ để trò mới không tự chạy khi vừa mở
              setRun(null);
              setGame(e.target.value as GameKey);
              try {
                localStorage.setItem('oral-game', e.target.value);
              } catch {
                /* bỏ qua */
              }
            }}
            className="h-10 min-w-0 max-w-full rounded-xl border-2 border-sun-500 bg-sun-500 px-3 text-[15px] font-bold text-navy-950 disabled:opacity-60 [&>option]:bg-white [&>option]:font-normal [&>option]:text-ink"
          >
            {GAMES.map((g) => (
              <option key={g.key} value={g.key}>
                {g.emoji} {g.name}
              </option>
            ))}
          </select>
          <span className="min-w-0 text-[13px] text-white/65">{GAMES.find((g) => g.key === game)?.hint}</span>
        </div>

        {/* Bộ lọc */}
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-white/85">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-[#f2b632]" checked={skipAbsent} onChange={(e) => setSkipAbsent(e.target.checked)} /> Bỏ qua em vắng
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-[#f2b632]" checked={skipCalled} onChange={(e) => setSkipCalled(e.target.checked)} /> Không gọi lại em đã lên hôm nay
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-[#f2b632]" checked={onlyNoScore} onChange={(e) => setOnlyNoScore(e.target.checked)} /> Chỉ em chưa có điểm miệng
          </label>
          {game !== 'cards' && (
            <label className="flex items-center gap-2">
              <Timer aria-hidden className="size-4 text-sun-500" /> Thời gian trò chơi
              <select
                className="h-7 rounded-sm border border-white/20 bg-white/10 px-1.5 text-[13px] text-white [&>option]:text-ink"
                value={duration}
                disabled={spinning}
                onChange={(e) => setDuration(Number(e.target.value))}
              >
                {DURATIONS.map((d) => (
                  <option key={d} value={d}>
                    {d} giây
                  </option>
                ))}
              </select>
            </label>
          )}
          <span className="text-white/60">
            Còn <b className="text-sun-500">{pool.length}</b>/{students.length} em trong lượt
          </span>
        </div>

        {/* Sân khấu */}
        <div className={cn('mt-5', full && 'flex flex-1 flex-col justify-center')}>
          {classes.isPending || (classId && q.isPending) ? (
            <ListSkeleton rows={4} />
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : !classId ? (
            <EmptyState title="Chưa có lớp" description="Thầy cô cần có lớp trong năm học hiện tại." />
          ) : !students.length ? (
            <EmptyState title="Lớp chưa có học sinh" description="Thêm học sinh vào lớp để dùng chức năng này." />
          ) : !shown.length ? (
            <div className="py-12 text-center">
              <p className="text-[44px]" aria-hidden>
                🎉
              </p>
              <p className="mt-2 text-[18px] font-semibold">Đã gọi hết học sinh trong lượt này!</p>
              <Button className="mt-4" onClick={() => setCalled([])}>
                <RotateCcw aria-hidden className="size-4" /> Bắt đầu lượt mới
              </Button>
            </div>
          ) : (
            <div style={{ zoom }}>
              {game === 'cards' ? (
                <Cards pool={shown} sound={sound} onDone={reveal} deal={deal} />
              ) : (
                (() => {
                  const G = GAME_VIEWS[game];
                  return <G key={game} pool={shown} run={run} sound={sound} duration={duration} onDone={reveal} />;
                })()
              )}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                {game === 'cards' ? (
                  <Button onClick={() => setDeal(deal + 1)} className="!h-12 !bg-sun-500 !px-6 !text-[16px] !text-navy-950 hover:!bg-sun-100">
                    <Shuffle aria-hidden className="size-5" /> Chia lại thẻ
                  </Button>
                ) : (
                  <button
                    type="button"
                    onClick={spin}
                    disabled={spinning}
                    className="rounded-full border-4 border-white bg-coral-600 px-10 py-3 text-[22px] font-black uppercase tracking-wide shadow-[0_6px_0_#7a2018] transition-transform hover:-translate-y-0.5 active:translate-y-1 active:shadow-none disabled:opacity-60"
                  >
                    {spinning ? 'Đang chọn…' : (GAMES.find((g) => g.key === game)?.action ?? 'Bắt đầu!')}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <Confetti burst={burst} />

        {/* Kết quả + chấm điểm */}
        {chosen && classId && (
          <ResultCard
            key={chosen.studentId + burst}
            s={students.find((x) => x.studentId === chosen.studentId) ?? chosen}
            saving={save.isPending}
            onClose={() => {
              call(chosen);
              setChosen(null);
            }}
            onAway={() => {
              if (!away.includes(chosen.studentId)) setAway([...away, chosen.studentId]);
              setChosen(null);
              toast.message(`Đã đánh dấu ${chosen.fullName} không có mặt hôm nay`);
            }}
            onSave={async (score, comment, publish) => {
              try {
                await save.mutateAsync({ studentId: chosen.studentId, score, comment, publish });
                call(chosen);
                toast.success(`Đã ghi điểm ${score} cho ${chosen.fullName}`);
                setChosen(null);
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Không lưu được điểm');
              }
            }}
          />
        )}
      </div>

      {/* Danh sách lớp */}
      {students.length > 0 && (
        <section className="mt-6 rounded-sm border border-ivory-300 bg-white p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-auto font-serif text-[19px] font-semibold text-navy-900">Danh sách lớp</h2>
            <span className="text-[13px] text-muted">
              Đã gọi {calledCount} · Có điểm miệng {scored}/{students.length}
              {q.data?.termName ? ` (${q.data.termName})` : ''}
            </span>
            <Button variant="ghost" size="sm" onClick={() => setCalled([])} disabled={!called.length}>
              <RotateCcw aria-hidden className="size-3.5" /> Làm mới lượt gọi
            </Button>
            {q.data?.assignmentId && (
              <Link href={`/teacher/assignments/${q.data.assignmentId}`} className="text-[13px] font-medium text-navy-700 hover:underline">
                Bảng điểm miệng →
              </Link>
            )}
          </div>
          {!q.data?.attendanceTaken && <p className="mt-1 text-[12.5px] text-subtle">Chưa điểm danh ngày này — điểm danh trước để tự bỏ qua học sinh vắng.</p>}
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {students.map((s) => {
              const isAway = s.absentToday || away.includes(s.studentId);
              return (
                <li key={s.studentId} className={cn('flex min-w-0 items-center gap-2 rounded-sm border px-2.5 py-2', isAway ? 'border-ivory-200 bg-ivory-100 opacity-60' : 'border-ivory-200')}>
                  <span className="w-6 shrink-0 text-right text-[12px] text-subtle tabular">{s.studentNumber ?? ''}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{s.fullName}</span>
                    <span className="block truncate text-[11.5px] text-subtle">
                      {isAway ? 'Vắng' : called.includes(s.studentId) ? 'Đã gọi hôm nay' : 'Chưa gọi'}
                      {s.comment ? ` · ${s.comment}` : ''}
                    </span>
                  </span>
                  {s.score !== null && <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-bold text-white tabular', scoreColor(s.score))}>{s.score}</span>}
                  <button
                    type="button"
                    className="shrink-0 rounded-sm border border-ivory-300 px-2 py-1 text-[12px] hover:bg-ivory-100 disabled:opacity-40"
                    disabled={spinning}
                    onClick={() => {
                      setChosen(s);
                      setBurst(0);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    title="Gọi trực tiếp em này"
                  >
                    Gọi
                  </button>
                  {isAway && away.includes(s.studentId) && (
                    <button type="button" className="shrink-0 text-[11.5px] text-navy-700 hover:underline" onClick={() => setAway(away.filter((x) => x !== s.studentId))}>
                      Có mặt
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function ResultCard({
  s,
  saving,
  onClose,
  onAway,
  onSave,
}: {
  s: OralStudent;
  saving: boolean;
  onClose: () => void;
  onAway: () => void;
  onSave: (score: number, comment: string, publish: boolean) => void;
}) {
  const [score, setScore] = useState<string>(s.score !== null ? String(s.score) : '');
  const [comment, setComment] = useState(s.comment ?? '');
  const [publish, setPublish] = useState(true);
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    if (left === null || left <= 0) return;
    const t = window.setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const n = Number(score.replace(',', '.'));
  const valid = score.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 10;

  return (
    <div className="absolute inset-0 z-50 grid place-items-center overflow-y-auto bg-navy-950/70 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`Kết quả: ${s.fullName}`}>
      <div className="animate-pop w-full max-w-lg rounded-3xl border-4 border-sun-500 bg-white p-5 text-ink shadow-2xl sm:p-7">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 text-center">
            <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-coral-600">Mời em lên trả bài</p>
            <p className="mt-1 break-words font-serif text-[34px] font-bold leading-tight text-navy-900 sm:text-[42px]">{s.fullName}</p>
            <p className="mt-1 text-[13px] text-muted">
              STT {s.studentNumber ?? '—'} · Mã HS {s.studentCode}
              {s.score !== null && ` · Điểm miệng hiện có: ${s.score}`}
            </p>
          </div>
          <button type="button" onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-ivory-100" aria-label="Đóng">
            <X className="size-5" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Timer aria-hidden className="size-4 text-muted" />
          {[30, 60, 120].map((sec) => (
            <button key={sec} type="button" onClick={() => setLeft(sec)} className="rounded-full border border-ivory-300 px-3 py-1 text-[12.5px] hover:bg-ivory-100">
              {sec < 60 ? `${sec} giây` : `${sec / 60} phút`}
            </button>
          ))}
          {left !== null && (
            <span className={cn('min-w-[64px] rounded-full px-3 py-1 text-center text-[18px] font-black tabular', left <= 5 ? 'animate-shake bg-coral-600 text-white' : 'bg-navy-900 text-sun-500')}>
              {left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Hết giờ!'}
            </span>
          )}
        </div>

        <div className="mt-5">
          <p className="text-[13px] font-medium">Điểm kiểm tra miệng</p>
          <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-8">
            {QUICK_SCORES.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setScore(String(v))}
                className={cn('h-11 rounded-xl text-[18px] font-bold transition-transform hover:-translate-y-0.5', score === String(v) ? cn(scoreColor(v), 'text-white ring-4 ring-sun-500/40') : 'bg-ivory-100 text-navy-900')}
              >
                {v}
              </button>
            ))}
          </div>
          <Input aria-label="Điểm khác" inputMode="decimal" placeholder="Điểm khác, ví dụ 7,5" className="mt-2 h-10" value={score} onChange={(e) => setScore(e.target.value)} />
        </div>

        <div className="mt-4">
          <p className="text-[13px] font-medium">Nhận xét</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {COMMENTS.map((c) => (
              <button key={c} type="button" onClick={() => setComment(c)} className={cn('rounded-full border px-2.5 py-1 text-[12px]', comment === c ? 'border-navy-700 bg-navy-900 text-white' : 'border-ivory-300 hover:bg-ivory-100')}>
                {c}
              </button>
            ))}
          </div>
          <Input aria-label="Nhận xét" className="mt-2 h-10" value={comment} maxLength={500} onChange={(e) => setComment(e.target.value)} placeholder="Nhận xét (không bắt buộc)" />
        </div>

        <label className="mt-4 flex items-center gap-2 text-[13px]">
          <input type="checkbox" className="size-4 accent-navy-700" checked={publish} onChange={(e) => setPublish(e.target.checked)} /> Học sinh xem được điểm ngay trong “Điểm của em”
        </label>

        <div className="mt-5 flex flex-wrap gap-2">
          <Button className="flex-1" loading={saving} disabled={!valid} onClick={() => onSave(Math.round(n * 100) / 100, comment.trim(), publish)}>
            <Check aria-hidden className="size-4" /> Ghi điểm
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Không chấm
          </Button>
          <Button variant="ghost" onClick={onAway} title="Em không có mặt — bỏ khỏi lượt quay hôm nay">
            <UserRoundX aria-hidden className="size-4" /> Vắng
          </Button>
        </div>
      </div>
    </div>
  );
}

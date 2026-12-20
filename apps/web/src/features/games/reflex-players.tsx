'use client';

/**
 * Trò chơi phản xạ: Bắn bóng bay, Mưa đáp án, Đập chuột (dữ liệu trắc nghiệm) và Truy tìm (dữ liệu cặp).
 * Điểm trong game (tốc độ + chuỗi đúng) chỉ để thi đua cho vui; điểm thang 10 vẫn do máy chủ chấm theo
 * phương án học sinh bấm ĐẦU TIÊN ở mỗi câu (gradeGame), nên không phụ thuộc máy nhanh hay chậm.
 * Chuyển động chạy bằng requestAnimationFrame và ghi thẳng transform vào phần tử (không render lại React mỗi khung hình).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, CornerDownLeft, Flame, SkipForward, Timer, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import { MAX_GAME_SPEED, MIN_GAME_SPEED, shuffle, typedAnswerAccepts, type GameAnswerMap, type GameDataMap } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { useLiveReport } from './live-progress';

type QuizMode = 'BALLOONS' | 'RAIN' | 'WHACK';
type Opt = { k: number; text: string };
type Reveal = { k: number | null; ok: boolean; answer: number } | null;

const HUES = ['#ef4444', '#f59e0b', '#16a34a', '#2563eb', '#9333ea', '#db2777', '#0d9488', '#ea580c'];
const DEFAULT_SECONDS = 12;

// ───────────────────────────── Âm thanh nhỏ (tắt được) ─────────────────────────────

const MUTE_KEY = 'teacheros:game-mute';
function useSound() {
  const [muted, setMuted] = useState(() => typeof window !== 'undefined' && window.localStorage.getItem(MUTE_KEY) === '1');
  const ctx = useRef<AudioContext | null>(null);
  const play = useCallback(
    (kind: 'ok' | 'bad' | 'timeout' | 'end') => {
      if (muted || typeof window === 'undefined') return;
      try {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        ctx.current ??= new AC();
        const c = ctx.current;
        const notes = kind === 'ok' ? [660, 880] : kind === 'end' ? [523, 659, 784, 1046] : kind === 'bad' ? [220, 160] : [300, 200];
        notes.forEach((f, i) => {
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = kind === 'bad' ? 'sawtooth' : 'triangle';
          o.frequency.value = f;
          const t = c.currentTime + i * 0.09;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
          o.connect(g).connect(c.destination);
          o.start(t);
          o.stop(t + 0.18);
        });
      } catch {
        /* trình duyệt chặn âm thanh: bỏ qua */
      }
    },
    [muted],
  );
  const toggle = () => {
    const m = !muted;
    setMuted(m);
    try {
      window.localStorage.setItem(MUTE_KEY, m ? '1' : '0');
    } catch {
      /* bỏ qua */
    }
  };
  return { play, muted, toggle };
}

/** Điểm một câu đúng: 100 + thưởng tốc độ (tối đa 100), nhân hệ số chuỗi đúng (tối đa ×2). */
function gain(leftMs: number, totalMs: number, combo: number) {
  const speed = Math.round(100 * Math.max(0, Math.min(1, leftMs / totalMs)));
  return Math.round((100 + speed) * (1 + Math.min(combo, 5) * 0.2));
}

const prefersReduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ───────────────────────────── Khung chung: đồng hồ, điểm, chuỗi ─────────────────────────────

export function Hud({
  label,
  target,
  index,
  total,
  leftMs,
  totalMs,
  score,
  combo,
  flash,
  sound,
}: {
  label: string;
  target: ReactNode;
  index: number;
  total: number;
  leftMs: number;
  totalMs: number;
  score: number;
  combo: number;
  flash: { ok: boolean; gain: number } | null;
  sound: ReturnType<typeof useSound>;
}) {
  const pct = Math.max(0, Math.min(100, (leftMs / totalMs) * 100));
  return (
    <div className="space-y-1.5 sm:space-y-2">
      <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] sm:gap-2 sm:text-[13px]">
        <span className="tabular rounded-full bg-ivory-100 px-2.5 py-1 font-semibold text-navy-800">
          Câu {Math.min(index + 1, total)}/{total}
        </span>
        <span className="tabular inline-flex items-center gap-1 rounded-full bg-sun-100 px-2.5 py-1 font-bold text-amber-700">
          <Trophy aria-hidden className="size-3.5" /> {score.toLocaleString('vi-VN')} điểm
        </span>
        {combo >= 2 && (
          <span className="inline-flex animate-pop items-center gap-1 rounded-full bg-coral-100 px-2.5 py-1 font-bold text-coral-600">
            <Flame aria-hidden className="size-3.5" /> Chuỗi {combo} · ×{(1 + Math.min(combo, 5) * 0.2).toFixed(1)}
          </span>
        )}
        <span className={cn('tabular ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold', pct < 30 ? 'bg-critical-soft text-critical' : 'bg-ivory-100 text-ink')}>
          <Timer aria-hidden className="size-3.5" /> {Math.ceil(leftMs / 1000)}s
        </span>
        <button type="button" onClick={sound.toggle} aria-label={sound.muted ? 'Bật âm thanh' : 'Tắt âm thanh'} className="grid size-8 place-items-center rounded-full text-muted hover:bg-ivory-100">
          {sound.muted ? <VolumeX aria-hidden className="size-4" /> : <Volume2 aria-hidden className="size-4" />}
        </button>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-ivory-200" aria-hidden>
        <div className={cn('h-full rounded-full transition-[width] duration-100 ease-linear', pct < 30 ? 'bg-critical' : 'bg-gradient-to-r from-leaf-600 to-sky-600')} style={{ width: `${pct}%` }} />
      </div>
      <div className="relative rounded-sm border border-ivory-300 bg-white px-3 py-2 text-center shadow-paper sm:px-4 sm:py-3">
        <p className="eyebrow">{label}</p>
        <div className="mt-0.5 whitespace-pre-line break-words font-serif text-[17px] font-semibold leading-6 text-navy-900 sm:mt-1 sm:text-[22px] sm:leading-7">{target}</div>
        {flash && (
          <span
            key={`${index}-${flash.gain}`}
            className={cn('absolute right-3 top-2 animate-pop rounded-full px-2.5 py-0.5 text-[14px] font-bold', flash.ok ? 'bg-positive-soft text-positive' : 'bg-critical-soft text-critical')}
            aria-live="polite"
          >
            {flash.ok ? `+${flash.gain}` : 'Sai rồi!'}
          </span>
        )}
      </div>
    </div>
  );
}

export function Summary({ score, correct, total, best, onDone }: { score: number; correct: number; total: number; best: number; onDone: () => void }) {
  return (
    <div className="animate-pop rounded-sm border border-ivory-300 bg-white px-5 py-8 text-center shadow-paper">
      <Trophy aria-hidden className="mx-auto size-12 text-amber-600" />
      <p className="mt-2 text-[14px] font-semibold uppercase tracking-wider text-muted">Hoàn thành!</p>
      <p className="tabular mt-1 font-serif text-[46px] font-semibold leading-none text-navy-900">{score.toLocaleString('vi-VN')}</p>
      <p className="text-[14px] text-muted">điểm thi đua</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2 text-[13px]">
        <span className="rounded-full bg-positive-soft px-3 py-1 text-positive">
          <b>{correct}</b>/{total} đúng
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-coral-100 px-3 py-1 text-coral-600">
          <Flame aria-hidden className="size-3.5" /> Chuỗi dài nhất: <b>{best}</b>
        </span>
      </div>
      <Button className="mt-5" onClick={onDone}>
        Xem điểm và đáp án
      </Button>
    </div>
  );
}

/**
 * Bộ đếm lượt chơi dùng chung: thứ tự câu ngẫu nhiên, đồng hồ từng câu, điểm, chuỗi đúng.
 * `answer(id)` = đáp án đúng của lượt `id`; `pick(k)` ghi lựa chọn đầu tiên rồi sang lượt sau.
 */
export function useRounds({
  count,
  seconds,
  showFeedback,
  answer,
  onFinish,
  progress,
}: {
  count: number;
  seconds?: number;
  showFeedback: boolean;
  answer: (id: number) => number;
  onFinish: (a: (number | null)[]) => void;
  /** Bài làm thật để báo khi chơi trực tiếp (mặc định: lựa chọn từng lượt) */
  progress?: () => unknown;
}) {
  const report = useLiveReport();
  const totalMs = (seconds && seconds > 0 ? seconds : DEFAULT_SECONDS) * 1000;
  const [order] = useState(() => shuffle(Array.from({ length: count }, (_, i) => i)));
  const [r, setR] = useState(0);
  const [reveal, setReveal] = useState<Reveal>(null);
  const [leftMs, setLeftMs] = useState(totalMs);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [best, setBest] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [flash, setFlash] = useState<{ ok: boolean; gain: number } | null>(null);
  const [done, setDone] = useState(false);
  const answers = useRef<(number | null)[]>(Array.from({ length: count }, () => null));
  const startAt = useRef(0);
  const resolved = useRef(false);
  const sound = useSound();
  const id = order[r];

  const pick = (k: number | null) => {
    if (resolved.current || done) return;
    resolved.current = true;
    const right = answer(id);
    const ok = k === right;
    answers.current[id] = k;
    report(progress ? progress() : [...answers.current], r + 1 >= count);
    const left = Math.max(0, totalMs - (performance.now() - startAt.current));
    if (ok) {
      const g = gain(left, totalMs, combo);
      setScore((s) => s + g);
      setCombo(combo + 1);
      setBest((b) => Math.max(b, combo + 1));
      setCorrect((c) => c + 1);
      setFlash({ ok: true, gain: g });
      sound.play('ok');
    } else {
      setCombo(0);
      setFlash({ ok: false, gain: 0 });
      sound.play(k === null ? 'timeout' : 'bad');
    }
    setReveal({ k, ok, answer: right });
    window.setTimeout(
      () => {
        if (r + 1 >= count) {
          setDone(true);
          sound.play('end');
          return;
        }
        setR(r + 1);
        setReveal(null);
        setFlash(null);
        setLeftMs(totalMs);
        resolved.current = false;
      },
      ok ? 650 : showFeedback ? 1500 : 800,
    );
  };
  const pickRef = useRef(pick);
  pickRef.current = pick;

  // Đồng hồ của lượt đang chơi
  useEffect(() => {
    if (done) return;
    startAt.current = performance.now();
    const t = window.setInterval(() => {
      if (resolved.current) return;
      const l = totalMs - (performance.now() - startAt.current);
      setLeftMs(Math.max(0, l));
      if (l <= 0) pickRef.current(null);
    }, 100);
    return () => window.clearInterval(t);
  }, [r, done, totalMs]);

  const finish = () => onFinish(answers.current);
  return { r, id, reveal, leftMs, totalMs, score, combo, best, correct, flash, done, pick, finish, sound, order };
}

// ───────────────────────────── Sân chơi: bóng bay ─────────────────────────────

const optWidth = (text: string, min: number, max: number) => Math.max(min, Math.min(max, 56 + text.length * 6.2));

function BalloonArena({ options, onPick, reveal, level, showFeedback, speed = 1 }: { options: Opt[]; onPick: (k: number) => void; reveal: Reveal; level: number; showFeedback: boolean; speed?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLButtonElement | null)[]>([]);
  const frozen = useRef(false);
  frozen.current = !!reveal;

  useEffect(() => {
    const b = box.current;
    if (!b) return;
    const W0 = b.clientWidth;
    const H0 = b.clientHeight;
    const slow = (prefersReduced() ? 0.4 : 1) * speed;
    // Bóng xuất hiện rải khắp sân, mỗi quả bay một hướng, tốc độ tăng dần theo câu
    const st = options.map((_, n) => {
      const el = els.current[n];
      const w = el?.offsetWidth ?? 120;
      const h = el?.offsetHeight ?? 150;
      const sp = (60 + Math.min(level, 15) * 7) * (0.75 + Math.random() * 0.7) * slow;
      const a = Math.random() * Math.PI * 2;
      return { x: Math.random() * Math.max(1, W0 - w), y: Math.random() * Math.max(1, H0 - h), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, w, h, ph: Math.random() * 6 };
    });
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const W = b.clientWidth;
      const H = b.clientHeight;
      st.forEach((s, n) => {
        if (!frozen.current) {
          // Đổi hướng bất chợt → bay loạn xạ
          if (Math.random() < dt * 0.9) {
            const a = Math.atan2(s.vy, s.vx) + (Math.random() - 0.5) * 2.4;
            const sp = Math.hypot(s.vx, s.vy);
            s.vx = Math.cos(a) * sp;
            s.vy = Math.sin(a) * sp;
          }
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          // Chạm thành sân thì bật lại
          if (s.x < 0) {
            s.x = 0;
            s.vx = Math.abs(s.vx);
          }
          if (s.x > W - s.w) {
            s.x = Math.max(0, W - s.w);
            s.vx = -Math.abs(s.vx);
          }
          if (s.y < 0) {
            s.y = 0;
            s.vy = Math.abs(s.vy);
          }
          if (s.y > H - s.h) {
            s.y = Math.max(0, H - s.h);
            s.vy = -Math.abs(s.vy);
          }
          s.ph += dt * 3;
        }
        const el = els.current[n];
        if (el) el.style.transform = `translate(${s.x}px, ${s.y}px) rotate(${Math.sin(s.ph) * 7}deg)`;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [options, level, speed]);

  return (
    <div ref={box} className="relative h-[min(calc(100dvh-250px),540px)] min-h-[300px] overflow-hidden rounded-sm border border-sky-200 bg-gradient-to-b from-sky-100 via-sky-50 to-white">
      <div aria-hidden className="pointer-events-none absolute -left-6 top-8 h-10 w-32 rounded-full bg-white/80 blur-[1px]" />
      <div aria-hidden className="pointer-events-none absolute right-10 top-24 h-8 w-24 rounded-full bg-white/70 blur-[1px]" />
      {options.map((o, n) => {
        const popped = reveal?.k === o.k;
        const isRight = reveal && showFeedback && o.k === reveal.answer;
        const w = optWidth(o.text, 92, 176);
        const color = HUES[(o.k + level) % HUES.length];
        return (
          <button
            key={o.k}
            ref={(el) => {
              els.current[n] = el;
            }}
            type="button"
            disabled={!!reveal}
            onPointerDown={(e) => {
              e.preventDefault();
              onPick(o.k);
            }}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onPick(o.k)}
            aria-label={`Bóng: ${o.text}`}
            className="absolute left-0 top-0 touch-none select-none will-change-transform focus-visible:outline-none"
            style={{ width: w }}
          >
            <span className={cn('block transition-all duration-300', popped && (reveal?.ok ? 'scale-150 opacity-0' : 'animate-shake opacity-60'), reveal && !popped && !isRight && 'opacity-40')}>
              <span
                className={cn('relative grid place-items-center rounded-[50%_50%_48%_48%] px-2.5 text-center font-bold leading-tight text-white shadow-[inset_-8px_-10px_0_rgb(0_0_0/0.12)]', isRight && 'ring-4 ring-sun-500 ring-offset-2')}
                style={{ height: Math.round(w * 1.15), background: `radial-gradient(circle at 32% 28%, rgb(255 255 255 / 0.55), transparent 28%), ${color}`, fontSize: o.text.length > 28 ? 12 : o.text.length > 14 ? 14 : 16 }}
              >
                <span className="line-clamp-4 break-words [text-shadow:0_1px_2px_rgb(0_0_0/0.35)]">{o.text}</span>
                <span aria-hidden className="absolute -bottom-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45" style={{ background: color }} />
              </span>
              <span aria-hidden className="mx-auto block h-7 w-px bg-navy-900/40" />
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ───────────────────────────── Sân chơi: mưa đáp án ─────────────────────────────

function RainArena({ options, onPick, reveal, level, showFeedback, speed = 1 }: { options: Opt[]; onPick: (k: number) => void; reveal: Reveal; level: number; showFeedback: boolean; speed?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLButtonElement | null)[]>([]);
  const frozen = useRef(false);
  frozen.current = !!reveal;
  const lanes = options.length;

  useEffect(() => {
    const b = box.current;
    if (!b) return;
    const slow = (prefersReduced() ? 0.5 : 1) * speed;
    const H0 = b.clientHeight;
    // Rơi hết chiều cao sân trong ~3,6 giây, nhanh dần theo câu
    const fall = () => (b.clientHeight / Math.max(1.6, 3.6 - Math.min(level, 12) * 0.15)) * (0.8 + Math.random() * 0.45) * slow;
    const laneOf = shuffle(Array.from({ length: lanes }, (_, i) => i));
    const st = options.map((_, n) => ({ lane: laneOf[n], y: -60 - Math.random() * H0 * 0.9, v: fall() }));
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const W = b.clientWidth;
      const H = b.clientHeight;
      const laneW = W / lanes;
      st.forEach((s, n) => {
        const el = els.current[n];
        const h = el?.offsetHeight ?? 50;
        if (!frozen.current) {
          s.y += s.v * dt;
          // Chạm đất → rơi lại từ trên, đổi làn với một giọt khác đang ở trên cao
          if (s.y > H) {
            s.y = -h - Math.random() * H * 0.5;
            s.v = fall();
            const other = st.find((o, j) => j !== n && o.y < 0 && Math.random() < 0.6);
            if (other) [s.lane, other.lane] = [other.lane, s.lane];
          }
        }
        if (el) {
          el.style.width = `${Math.max(64, laneW - 10)}px`;
          el.style.transform = `translate(${s.lane * laneW + 5}px, ${s.y}px)`;
        }
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [options, level, lanes, speed]);

  return (
    <div ref={box} className="relative h-[min(calc(100dvh-250px),540px)] min-h-[300px] overflow-hidden rounded-sm border border-navy-700/30 bg-gradient-to-b from-navy-900 via-navy-800 to-sky-700">
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-3 bg-leaf-600" />
      {options.map((o, n) => {
        const hit = reveal?.k === o.k;
        const isRight = reveal && showFeedback && o.k === reveal.answer;
        return (
          <button
            key={o.k}
            ref={(el) => {
              els.current[n] = el;
            }}
            type="button"
            disabled={!!reveal}
            onPointerDown={(e) => {
              e.preventDefault();
              onPick(o.k);
            }}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onPick(o.k)}
            aria-label={`Đáp án rơi: ${o.text}`}
            className="absolute left-0 top-0 touch-none select-none will-change-transform focus-visible:outline-none"
          >
            <span
              className={cn(
                'block rounded-[999px_999px_18px_18px] border-2 border-white/70 px-2 py-2.5 text-center text-[14px] font-bold leading-tight text-white shadow-lg transition-all',
                hit && (reveal?.ok ? 'scale-110 bg-positive' : 'animate-shake bg-critical'),
                isRight && !hit && 'bg-positive ring-4 ring-sun-500',
                reveal && !hit && !isRight && 'opacity-40',
              )}
              style={hit || isRight ? undefined : { background: `linear-gradient(180deg, ${HUES[(o.k * 3 + level) % HUES.length]}, rgb(0 0 0 / 0.25))` }}
            >
              <span className="line-clamp-3 break-words">{o.text}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ───────────────────────────── Sân chơi: đập chuột ─────────────────────────────

type Mole = { k: number; until: number };

function WhackArena({ options, onPick, reveal, level, showFeedback, answer, speed = 1 }: { options: Opt[]; onPick: (k: number) => void; reveal: Reveal; level: number; showFeedback: boolean; answer: number; speed?: number }) {
  const [holes, setHoles] = useState<(Mole | null)[]>(() => Array(9).fill(null));
  const state = useRef({ holes: Array<Mole | null>(9).fill(null), next: 0, sinceRight: 0 });
  const frozen = useRef(false);
  frozen.current = !!reveal;

  useEffect(() => {
    const s = state.current;
    s.holes = Array(9).fill(null);
    s.next = performance.now() + 250;
    s.sinceRight = 0;
    // Thời gian thò lên: tốc độ cao = ngắn hơn
    const slow = (prefersReduced() ? 1.5 : 1) / speed;
    const upMs = () => Math.max(750, 1550 - Math.min(level, 12) * 60) * slow * (0.85 + Math.random() * 0.3);
    const t = window.setInterval(() => {
      if (frozen.current) return;
      const now = performance.now();
      let changed = false;
      s.holes = s.holes.map((m) => {
        if (m && m.until <= now) {
          changed = true;
          return null;
        }
        return m;
      });
      const up = s.holes.filter(Boolean).length;
      if (now >= s.next && up < Math.min(3, options.length)) {
        const shown = new Set(s.holes.filter(Boolean).map((m) => m!.k));
        // Đáp án đúng thò lên ít nhất mỗi 3 lần để ai canh kỹ cũng có cơ hội
        const wantRight = s.sinceRight >= 2 || Math.random() < 0.34;
        const pool = options.map((o) => o.k).filter((k) => !shown.has(k));
        const k = wantRight && pool.includes(answer) ? answer : pool[Math.floor(Math.random() * pool.length)];
        if (k !== undefined) {
          s.sinceRight = k === answer ? 0 : s.sinceRight + 1;
          const free = s.holes.map((m, i) => (m ? -1 : i)).filter((i) => i >= 0);
          const at = free[Math.floor(Math.random() * free.length)];
          s.holes = s.holes.map((m, i) => (i === at ? { k, until: now + upMs() } : m));
          changed = true;
        }
        s.next = now + (420 + Math.random() * 420) * slow;
      }
      if (changed) setHoles(s.holes);
    }, 80);
    return () => window.clearInterval(t);
  }, [options, level, answer, speed]);

  const text = (k: number) => options.find((o) => o.k === k)?.text ?? '';
  return (
    <div className="grid h-[min(calc(100dvh-250px),540px)] min-h-[300px] grid-cols-3 grid-rows-3 gap-2 rounded-sm border border-leaf-600/30 bg-gradient-to-b from-leaf-100 to-leaf-600/30 p-2 sm:gap-3 sm:p-3">
      {holes.map((m, i) => {
        const hit = m && reveal?.k === m.k;
        const isRight = m && reveal && showFeedback && m.k === reveal.answer;
        return (
          <div key={i} className="relative overflow-hidden rounded-[40%_40%_14px_14px]">
            <div aria-hidden className="absolute inset-x-1 bottom-1 h-[34%] rounded-[50%] bg-[#3b2a1a] shadow-[inset_0_6px_10px_rgb(0_0_0/0.6)]" />
            <button
              type="button"
              disabled={!m || !!reveal}
              tabIndex={m ? 0 : -1}
              onPointerDown={(e) => {
                e.preventDefault();
                if (m) onPick(m.k);
              }}
              onKeyDown={(e) => m && (e.key === 'Enter' || e.key === ' ') && onPick(m.k)}
              aria-label={m ? `Đập: ${text(m.k)}` : 'Hang trống'}
              className={cn(
                'absolute inset-x-[8%] bottom-[10%] top-[6%] touch-none select-none transition-transform duration-200 ease-out',
                m ? 'translate-y-0' : 'translate-y-[110%]',
              )}
            >
              <span
                className={cn(
                  'flex h-full flex-col items-center justify-start rounded-[46%_46%_20%_20%] bg-gradient-to-b from-[#a47148] to-[#7a5230] pt-1 shadow-md transition-all',
                  hit && (reveal?.ok ? 'scale-90 brightness-125' : 'animate-shake'),
                  isRight && 'ring-4 ring-sun-500',
                )}
              >
                <span aria-hidden className="text-[18px] leading-5 sm:text-[22px]">
                  {hit ? (reveal?.ok ? '😵' : '😜') : '🐹'}
                </span>
                {m && (
                  <span className={cn('mx-1 mt-0.5 line-clamp-3 rounded-xs px-1.5 py-0.5 text-center text-[11.5px] font-bold leading-tight sm:text-[13.5px]', hit ? (reveal?.ok ? 'bg-positive text-white' : 'bg-critical text-white') : 'bg-white text-navy-900')}>
                    {text(m.k)}
                  </span>
                )}
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}

// ───────────────────────────── Người chơi trắc nghiệm phản xạ ─────────────────────────────

export function ReflexQuizPlayer({ mode, data, showFeedback, onFinish }: { mode: QuizMode; data: GameDataMap['BALLOONS']; showFeedback: boolean; onFinish: (a: GameAnswerMap['BALLOONS']) => void }) {
  const items = data.items;
  const g = useRounds({ count: items.length, seconds: data.secondsPerItem, showFeedback, answer: (id) => items[id].answer, onFinish });
  const item = items[g.id];
  // Phương án xáo mỗi câu (giữ chỉ số gốc để chấm)
  const options = useMemo(() => shuffle(item.options.map((text, k) => ({ k, text }))), [item]);

  if (g.done) return <Summary score={g.score} correct={g.correct} total={items.length} best={g.best} onDone={g.finish} />;
  const label = mode === 'BALLOONS' ? 'Bắn quả bóng mang đáp án đúng' : mode === 'RAIN' ? 'Hứng đáp án đúng trước khi chạm đất' : 'Đập con mang đáp án đúng';
  const speed = Math.min(MAX_GAME_SPEED, Math.max(MIN_GAME_SPEED, Number(data.speed) || 1));
  const arena = { options, onPick: (k: number) => g.pick(k), reveal: g.reveal, level: g.r, showFeedback, speed };
  return (
    <div className="space-y-3">
      <Hud label={label} target={item.prompt} index={g.r} total={items.length} leftMs={g.leftMs} totalMs={g.totalMs} score={g.score} combo={g.combo} flash={g.flash} sound={g.sound} />
      <div key={g.r}>
        {mode === 'BALLOONS' && <BalloonArena {...arena} />}
        {mode === 'RAIN' && <RainArena {...arena} />}
        {mode === 'WHACK' && <WhackArena {...arena} answer={item.answer} />}
      </div>
      {g.reveal && !g.reveal.ok && showFeedback && (
        <p className="flex animate-pop items-center gap-1.5 rounded-xs bg-ivory-100 px-3 py-2 text-[14px]">
          {g.reveal.k === null ? <Timer aria-hidden className="size-4 text-critical" /> : <X aria-hidden className="size-4 text-critical" />}
          {g.reveal.k === null ? 'Hết giờ! ' : 'Chưa đúng. '}Đáp án: <b className="text-positive">{item.options[item.answer]}</b>
        </p>
      )}
    </div>
  );
}

// ───────────────────────────── Truy tìm ─────────────────────────────

type Slot = { left: number; top: number; rot: number; w: number };
type Layout = { slots: Map<number, Slot>; height: number; small: boolean };

/**
 * Rải thẻ vào lưới rồi lệch ngẫu nhiên trong ô + nghiêng → trông lộn xộn mà không chồng lên nhau.
 * Chọn số cột sao cho cả bảng vừa chiều cao `H` (màn hình điện thoại); thẻ nhỏ lại khi chật.
 */
function scatter(ids: number[], W: number, H: number): Layout {
  const n = Math.max(1, ids.length);
  const MIN_CELL_W = 74;
  const MIN_CELL_H = 56;
  const maxCols = Math.max(2, Math.min(n, Math.floor(W / MIN_CELL_W)));
  let cols = Math.max(2, Math.min(n, Math.floor(W / 118)));
  // Thêm cột đến khi đủ thấp (hoặc ô đã hẹp tối đa)
  while (cols < maxCols && Math.ceil(n / cols) * MIN_CELL_H > H - 12) cols++;
  const rows = Math.max(1, Math.ceil(n / cols));
  const cellW = W / cols;
  const cellH = Math.max(MIN_CELL_H, Math.min(78, (H - 12) / rows));
  const small = cellW < 100 || cellH < 64;
  const cardW = Math.min(150, cellW * (small ? 0.92 : 0.86));
  const cardH = small ? 54 : 62;
  const tilt = small ? 10 : 24;
  const cells = shuffle(Array.from({ length: cols * rows }, (_, i) => i));
  const slots = new Map<number, Slot>();
  ids.forEach((id, j) => {
    const c = cells[j];
    const col = c % cols;
    const row = Math.floor(c / cols);
    const jx = (cellW - cardW) * Math.random();
    const jy = Math.random() * Math.max(0, cellH - cardH);
    slots.set(id, { left: col * cellW + jx, top: row * cellH + jy + 6, rot: (Math.random() - 0.5) * tilt, w: cardW });
  });
  return { slots, height: rows * cellH + 18, small };
}

export function SpotPlayer({ data, showFeedback, onFinish }: { data: GameDataMap['SPOT']; showFeedback: boolean; onFinish: (a: GameAnswerMap['SPOT']) => void }) {
  const pairs = data.pairs;
  const g = useRounds({ count: pairs.length, seconds: data.secondsPerItem ?? 15, showFeedback, answer: (id) => id, onFinish });
  const board = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [avail, setAvail] = useState(420);
  const [found, setFound] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    const el = board.current;
    if (!el) return;
    // Chiều cao còn lại của màn hình dưới khung câu hỏi (trừ thanh trên cùng + dòng ghi chú)
    const measure = () => {
      setWidth(el.clientWidth);
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const above = root.current ? el.getBoundingClientRect().top - root.current.getBoundingClientRect().top : 160;
      setAvail(Math.max(240, Math.min(560, vh - 72 - above - 36)));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    measure();
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [g.done]);

  // Thẻ đã xong lượt (đúng hay sai) rời bảng; mỗi lượt mới bảng xáo lại vị trí
  useEffect(() => {
    if (g.reveal) setFound((f) => new Set(f).add(g.reveal!.answer));
  }, [g.reveal]);
  const remaining = useMemo(() => pairs.map((_, i) => i).filter((i) => !found.has(i) || i === g.reveal?.answer), [pairs, found, g.reveal]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ xáo lại khi sang lượt mới hoặc đổi cỡ bảng
  const layout = useMemo(() => scatter(remaining, Math.max(240, width), avail), [g.r, width, avail, pairs.length]);

  if (g.done) return <Summary score={g.score} correct={g.correct} total={pairs.length} best={g.best} onDone={g.finish} />;
  const target = pairs[g.id];
  return (
    <div ref={root} className="space-y-3">
      <Hud label="Tìm thẻ tương ứng với" target={target.left} index={g.r} total={pairs.length} leftMs={g.leftMs} totalMs={g.totalMs} score={g.score} combo={g.combo} flash={g.flash} sound={g.sound} />
      <div
        ref={board}
        className="relative overflow-hidden rounded-sm border border-grape-600/25 bg-[radial-gradient(#d8c8f0_1px,transparent_1px)] bg-grape-100/40 [background-size:18px_18px]"
        style={{ height: Math.max(Math.min(320, avail), layout.height) }}
      >
        {remaining.map((id) => {
          const s = layout.slots.get(id);
          if (!s) return null;
          const hit = g.reveal?.k === id;
          const isRight = g.reveal && id === g.reveal.answer && (g.reveal.ok || showFeedback);
          return (
            <button
              key={id}
              type="button"
              disabled={!!g.reveal}
              onClick={() => g.pick(id)}
              className={cn(
                'absolute select-none rounded-sm border-2 bg-white text-center font-semibold leading-tight text-navy-900 shadow-md transition-[left,top,transform,opacity] duration-500 hover:z-10 hover:scale-105 hover:border-grape-600',
                layout.small ? 'px-1 py-1 text-[11.5px]' : 'px-2 py-1.5 text-[13px]',
                'border-ivory-300',
                hit && !g.reveal?.ok && 'animate-shake border-critical bg-critical-soft',
                isRight && 'scale-110 border-positive bg-positive-soft',
                g.reveal && !hit && !isRight && 'opacity-50',
              )}
              style={{ left: s.left, top: s.top, width: s.w, transform: `rotate(${isRight ? 0 : s.rot}deg)` }}
            >
              <span className="line-clamp-3 break-words">{pairs[id].right}</span>
              {isRight && <Check aria-hidden className="absolute -right-2 -top-2 size-5 rounded-full bg-positive p-0.5 text-white" />}
            </button>
          );
        })}
      </div>
      <p className="text-center text-[12.5px] text-muted">Còn {pairs.length - g.r - (g.reveal ? 1 : 0)} thẻ cần tìm · bảng xáo lại sau mỗi lượt</p>
    </div>
  );
}

// ───────────────────────────── Trả lời nhanh (tự gõ) ─────────────────────────────

/**
 * Học sinh tự gõ câu trả lời ngắn trong thời gian giới hạn. Dùng chung bộ đếm lượt `useRounds`:
 * lượt "đúng" ghi 1, "sai" ghi 0. Câu chữ thật được giữ riêng và gửi lên để máy chủ chấm lại.
 */
export function TypeAnswerPlayer({ data, showFeedback, onFinish }: { data: GameDataMap['TYPE_ANSWER']; showFeedback: boolean; onFinish: (a: GameAnswerMap['TYPE_ANSWER']) => void }) {
  const items = data.items;
  const texts = useRef<string[]>(items.map(() => ''));
  const g = useRounds({ count: items.length, seconds: data.secondsPerItem || 20, showFeedback, answer: () => 1, onFinish: () => onFinish(texts.current), progress: () => [...texts.current] });
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const item = items[g.id];

  // Sang câu mới: xoá ô nhập và đặt con trỏ sẵn để gõ ngay
  useEffect(() => {
    setText('');
    input.current?.focus();
  }, [g.r]);

  if (g.done) return <Summary score={g.score} correct={g.correct} total={items.length} best={g.best} onDone={g.finish} />;
  const submit = (value: string) => {
    if (g.reveal) return;
    texts.current[g.id] = value.slice(0, 300);
    g.pick(typedAnswerAccepts(item.answer, value, !!data.ignoreAccents) ? 1 : 0);
  };
  const expected = item.answer.split('|')[0].trim();
  const rv = g.reveal;
  return (
    <div className="space-y-3">
      <Hud label="Gõ câu trả lời" target={item.prompt} index={g.r} total={items.length} leftMs={g.leftMs} totalMs={g.totalMs} score={g.score} combo={g.combo} flash={g.flash} sound={g.sound} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) submit(text);
        }}
        className={cn(
          'rounded-sm border-2 bg-white p-4 transition-colors sm:p-6',
          !rv ? 'border-teal-600/40' : rv.ok ? 'border-positive bg-positive-soft/40' : 'animate-shake border-critical bg-critical-soft/40',
        )}
      >
        <label htmlFor="type-answer" className="sr-only">
          Câu trả lời
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="type-answer"
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={!!rv}
            maxLength={300}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Gõ đáp án rồi nhấn Enter…"
            className="h-14 min-w-0 flex-1 rounded-sm border border-ivory-300 bg-white px-4 text-[20px] font-semibold text-navy-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/20 disabled:bg-transparent"
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={!!rv || !text.trim()} className="h-14 flex-1 bg-teal-600 px-6 text-[16px] hover:bg-teal-600/90 sm:flex-none">
              <CornerDownLeft aria-hidden className="size-5" /> Trả lời
            </Button>
            <Button type="button" variant="secondary" disabled={!!rv} onClick={() => submit('')} className="h-14" aria-label="Bỏ qua câu này" title="Bỏ qua">
              <SkipForward aria-hidden className="size-5" />
            </Button>
          </div>
        </div>
        <div className="mt-3 min-h-6 text-[15px]" aria-live="polite">
          {rv?.ok && (
            <p className="flex animate-pop items-center gap-1.5 font-semibold text-positive">
              <Check aria-hidden className="size-5" /> Chính xác!
            </p>
          )}
          {rv && !rv.ok && (
            <p className="flex animate-pop flex-wrap items-center gap-1.5">
              {rv.k === null ? <Timer aria-hidden className="size-5 text-critical" /> : <X aria-hidden className="size-5 text-critical" />}
              <span className="font-semibold text-critical">{rv.k === null ? 'Hết giờ!' : texts.current[g.id] ? 'Chưa đúng.' : 'Bỏ qua.'}</span>
              {showFeedback && (
                <>
                  Đáp án: <b className="text-positive">{expected}</b>
                </>
              )}
            </p>
          )}
          {rv && showFeedback && item.explain && <p className="mt-1 text-[13.5px] text-muted">{item.explain}</p>}
          {!rv && <p className="text-[12.5px] text-subtle">Không phân biệt chữ hoa / thường{data.ignoreAccents ? ', gõ không dấu cũng được' : ''}. Trả lời càng nhanh càng nhiều điểm.</p>}
        </div>
      </form>
    </div>
  );
}

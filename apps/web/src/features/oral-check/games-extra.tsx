'use client';

/**
 * 10 trò chọn học sinh bổ sung. Người được gọi luôn quyết định trước (công bằng),
 * mọi hiệu ứng co giãn theo `duration` giáo viên chọn.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { OralStudent } from './api';
import { SEG_COLORS, sfx, shortName, tone, useAnim, type GameProps } from './games';
import { shuffle, useClock, useTimers } from './games-more';

// ───────── Tiện ích chung ─────────
const fx = {
  boom: (on: boolean) => {
    if (!on) return;
    [90, 70, 55].forEach((f, i) => tone(f, 0.4, 'sawtooth', 0.12, i * 0.05));
    tone(38, 0.7, 'square', 0.08);
  },
  hop: (on: boolean) => {
    if (!on) return;
    tone(480, 0.06, 'sine', 0.08);
    tone(820, 0.07, 'sine', 0.07, 0.05);
  },
  whack: (on: boolean) => on && tone(150, 0.12, 'square', 0.1),
  crack: (on: boolean) => on && tone(1500 + Math.random() * 500, 0.04, 'square', 0.04),
  chug: (on: boolean) => on && tone(95 + Math.random() * 20, 0.09, 'sawtooth', 0.05),
  bell: (on: boolean) => {
    if (!on) return;
    tone(1320, 0.35, 'sine', 0.08);
    tone(1320, 0.35, 'sine', 0.08, 0.3);
  },
  whoosh: (on: boolean) => on && [600, 450, 300].forEach((f, i) => tone(f, 0.08, 'triangle', 0.05, i * 0.04)),
};

const num = (s: OralStudent, i: number) => s.studentNumber ?? i + 1;
const given = (s: OralStudent) => shortName(s).split(' ').pop() ?? '';
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** Mốc thời gian cho `steps` bước: nhanh lúc đầu, chậm dần; bước cuối rơi đúng `total` ms. */
function slowTimes(steps: number, total: number, curve = 520) {
  const raw = Array.from({ length: steps }, (_, i) => 55 + Math.pow(i / steps, 3) * curve);
  const k = total / raw.reduce((a, b) => a + b, 0);
  let t = 0;
  return raw.map((r) => (t += r * k));
}

/** Rải n điểm thành lưới so le có lệch ngẫu nhiên, đơn vị % (x, y). */
function scatter(n: number, aspect = 1.8, box = { x0: 7, x1: 93, y0: 10, y1: 90 }) {
  const cols = Math.max(1, Math.ceil(Math.sqrt(n * aspect)));
  const rows = Math.max(1, Math.ceil(n / cols));
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const stagger = rows > 1 && cols > 1 ? (r % 2 ? 0.22 : -0.22) : 0;
    return {
      x: box.x0 + ((c + 0.5 + stagger) / cols) * w + (Math.random() - 0.5) * (w / cols) * 0.25,
      y: box.y0 + ((r + 0.5) / rows) * h + (Math.random() - 0.5) * (h / rows) * 0.25,
    };
  });
}

/** Kế hoạch đua: mỗi người 8 chặng tốc độ ngẫu nhiên, người thắng về đích đúng lúc kết thúc. */
function racePlans(pool: OralStudent[], winnerId: string, K = 8) {
  const rival = Math.floor(Math.random() * pool.length);
  return pool.map((s, i) => {
    const final = s.studentId === winnerId ? 1 : i === rival ? 0.94 + Math.random() * 0.04 : 0.6 + Math.random() * 0.33;
    const inc = Array.from({ length: K }, () => 0.35 + Math.random() * 1.3);
    const sum = inc.reduce((a, b) => a + b, 0);
    const cum = [0];
    inc.forEach((v) => cum.push(cum[cum.length - 1] + (v / sum) * final));
    return cum;
  });
}
function planAt(cum: number[], t: number) {
  const K = cum.length - 1;
  const k = Math.min(K - 1, Math.floor(t * K));
  return cum[k] + (cum[k + 1] - cum[k]) * (t * K - k);
}

/** Đồng hồ theo lượt chơi: số ms đã trôi kể từ khi bắt đầu, null khi chưa chơi. */
function useRunClock(run: GameProps['run'], pool: OralStudent[]) {
  const now = useClock();
  const [start, setStart] = useState<number | null>(null);
  const nowRef = useRef(0);
  useEffect(() => {
    nowRef.current = now;
  }, [now]);
  useEffect(() => {
    if (run) setStart(nowRef.current);
  }, [run?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setStart(null), [pool]);
  return { now, elapsed: start === null ? null : (now - start) * 1000 };
}

function Countdown({ count }: { count: number | null }) {
  if (count === null) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-[3000] grid place-items-center">
      <span key={count} className="animate-pop font-serif text-[110px] font-black text-sun-500 drop-shadow-[0_6px_0_#12213a]">
        {count === 0 ? 'BAY!' : count}
      </span>
    </div>
  );
}

function Banner({ show, children }: { show: boolean; children: ReactNode }) {
  return <p className={cn('mb-2 min-h-[28px] text-center text-[17px] font-bold text-white transition-opacity', show ? 'opacity-100' : 'opacity-0')}>{children}</p>;
}

// ═════════ 1. Phóng tên lửa ═════════
export function Rockets({ pool, run, sound, duration, onDone }: GameProps) {
  const [pos, setPos] = useState<number[]>(() => pool.map(() => 0));
  const [count, setCount] = useState<number | null>(null);
  const [winnerId, setWinnerId] = useState<string | null>(null);
  const timers = useTimers();
  const raf = useRef(0);
  const stars = useMemo(() => Array.from({ length: 50 }, () => ({ x: Math.random() * 100, y: Math.random() * 80, s: 1 + Math.random() * 2 })), []);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => {
    setPos(pool.map(() => 0));
    setWinnerId(null);
  }, [pool]);
  useEffect(() => {
    if (!run) return;
    timers.clear();
    cancelAnimationFrame(raf.current);
    setWinnerId(null);
    setPos(pool.map(() => 0));
    const plans = racePlans(pool, run.winner.studentId);
    [3, 2, 1].forEach((n, i) =>
      timers.add(() => {
        setCount(n);
        sfx.beep(sound, 440 + i * 80);
      }, i * 700),
    );
    timers.add(() => {
      setCount(0);
      fx.boom(sound);
      const start = performance.now();
      let lastT = 0;
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / (duration * 1000));
        setPos(plans.map((c) => planAt(c, t)));
        if (now - lastT > 380) {
          lastT = now;
          tone(180 + Math.random() * 90, 0.16, 'sawtooth', 0.025);
        }
        if (t < 1) raf.current = requestAnimationFrame(step);
        else {
          setCount(null);
          setWinnerId(run.winner.studentId);
          timers.add(() => onDone(run.winner), 1000);
        }
      };
      raf.current = requestAnimationFrame(step);
    }, 2100);
  }, [run?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = pool.length;
  const size = n <= 10 ? 52 : n <= 20 ? 40 : n <= 32 ? 32 : 26;
  const leader = pos.indexOf(Math.max(...pos));
  const flying = pos.some((p) => p > 0);
  return (
    <div className="relative mx-auto w-full max-w-6xl">
      <Banner show={flying}>
        {winnerId ? '🏆 Lên mặt trăng đầu tiên: ' : '🥇 Dẫn đầu: '}
        <span className="text-sun-500">{pool[leader]?.fullName}</span>
      </Banner>
      <div className="relative h-[min(64vh,520px)] overflow-hidden rounded-2xl border-4 border-white/20 bg-gradient-to-b from-[#060a1f] via-[#17245a] to-[#3b5aa8] shadow-xl">
        {stars.map((s, i) => (
          <span key={i} className="absolute rounded-full bg-white/80" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s }} aria-hidden />
        ))}
        <span className="absolute left-1/2 top-1 -translate-x-1/2 text-[56px] leading-none" aria-hidden>
          🌕
        </span>
        <div className="absolute inset-x-0 top-[15%] border-t-2 border-dashed border-sun-500/70" aria-hidden />
        <div className="absolute inset-x-0 bottom-0 h-[9%] bg-gradient-to-b from-[#6b7280] to-[#374151]" aria-hidden />
        {pool.map((s, i) => {
          const p = pos[i] ?? 0;
          const win = winnerId === s.studentId;
          return (
            <div
              key={s.studentId}
              className="absolute flex -translate-x-1/2 flex-col items-center"
              style={{ left: `${((i + 0.5) / n) * 100}%`, bottom: `calc(9% + ${p} * (76% - ${size * 2}px))`, zIndex: win ? 999 : i === leader ? 500 : 1 }}
            >
              <span className={cn('leading-none', i === leader && flying && 'drop-shadow-[0_0_10px_rgb(242_182_50)]')} style={{ fontSize: size, transform: 'rotate(-45deg)' }} aria-hidden>
                🚀
              </span>
              {p > 0 && p < 1 && (
                <span className="-mt-1 animate-pulse leading-none" style={{ fontSize: size * 0.55, transform: 'rotate(180deg)' }} aria-hidden>
                  🔥
                </span>
              )}
              <span className={cn('mt-0.5 whitespace-nowrap rounded-full px-1 text-[11px] font-bold', win ? 'bg-sun-500 text-navy-950' : 'bg-white/90 text-navy-900')}>
                {n > 24 ? num(s, i) : given(s)}
              </span>
            </div>
          );
        })}
      </div>
      <Countdown count={count} />
    </div>
  );
}

// ═════════ 2. Ném phi tiêu ═════════
export function Darts({ pool, run, sound, duration, onDone }: GameProps) {
  const [rot, setRot] = useState(0);
  const rotRef = useRef(0);
  const [dart, setDart] = useState<'idle' | 'fly' | 'hit'>('idle');
  const anim = useAnim();
  const timers = useTimers();
  const n = pool.length;
  const seg = 360 / Math.max(1, n);
  useEffect(() => setDart('idle'), [pool]);
  useEffect(() => {
    if (!run) return;
    timers.clear();
    setDart('idle');
    const w = pool.findIndex((s) => s.studentId === run.winner.studentId);
    const from = rotRef.current;
    const target = -((w + 0.5) * seg) + (Math.random() - 0.5) * seg * 0.5;
    const delta = (((target - from) % 360) + 360) % 360;
    const to = from + 360 * Math.max(2, Math.round(duration * 0.8)) + delta;
    let lastSeg = Math.floor(from / seg);
    anim(
      duration * 1000,
      (p) => {
        const r = from + (to - from) * p;
        rotRef.current = r;
        setRot(r);
        const cur = Math.floor(r / seg);
        if (cur !== lastSeg) {
          lastSeg = cur;
          sfx.tick(sound);
        }
      },
      () => {
        setDart('fly');
        fx.whoosh(sound);
        timers.add(() => {
          setDart('hit');
          fx.whack(sound);
        }, 550);
        timers.add(() => onDone(run.winner), 1300);
      },
    );
  }, [run?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const R = 200;
  const pt = (deg: number, r: number) => [R + r * Math.sin((deg * Math.PI) / 180), R - r * Math.cos((deg * Math.PI) / 180)];
  const fs = n <= 10 ? 15 : n <= 20 ? 12 : n <= 32 ? 10 : 8.5;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[min(76vh,540px)]">
      <svg viewBox="0 0 400 400" className="size-full drop-shadow-2xl" role="img" aria-label="Bảng phi tiêu">
        <circle cx={R} cy={R} r={R} fill="#2b1b0e" />
        <g style={{ transform: `rotate(${rot}deg)`, transformOrigin: '200px 200px' }}>
          {pool.map((s, i) => {
            const a0 = i * seg;
            const a1 = (i + 1) * seg;
            const wedge = (r1: number, r2: number) => {
              const [x1, y1] = pt(a0, r2);
              const [x2, y2] = pt(a1, r2);
              const [x3, y3] = pt(a1, r1);
              const [x4, y4] = pt(a0, r1);
              const big = seg > 180 ? 1 : 0;
              return `M${x1} ${y1} A${r2} ${r2} 0 ${big} 1 ${x2} ${y2} L${x3} ${y3} A${r1} ${r1} 0 ${big} 0 ${x4} ${y4} Z`;
            };
            const dark = i % 2 === 0;
            return (
              <g key={s.studentId}>
                {n === 1 ? (
                  <circle cx={R} cy={R} r={180} fill="#f5e6c8" />
                ) : (
                  <>
                    <path d={wedge(36, 166)} fill={dark ? '#1c1c1c' : '#f5e6c8'} />
                    <path d={wedge(166, 182)} fill={dark ? '#d64541' : '#2f9e44'} />
                    <path d={wedge(98, 110)} fill={dark ? '#d64541' : '#2f9e44'} />
                  </>
                )}
                <g transform={`translate(${R} ${R}) rotate(${(i + 0.5) * seg - 90})`}>
                  <text x={160} y={0} dominantBaseline="middle" textAnchor="end" fontSize={fs} fontWeight={800} fill={dark ? '#fff' : '#1c1c1c'}>
                    {(n > 24 ? `${num(s, i)} ${given(s)}` : `${num(s, i)}. ${shortName(s)}`).slice(0, 16)}
                  </text>
                </g>
              </g>
            );
          })}
        </g>
        <circle cx={R} cy={R} r={36} fill="#2f9e44" stroke="#1c1c1c" strokeWidth={2} />
        <circle cx={R} cy={R} r={16} fill="#d64541" stroke="#1c1c1c" strokeWidth={2} />
        <path d="M188 4 L212 4 L200 22 Z" fill="#f2b632" stroke="#12213a" strokeWidth={2} />
      </svg>
      {/* Phi tiêu: mũi ở góc trên-trái của hình, cắm vào điểm trên cùng của bảng */}
      <svg
        viewBox="0 0 80 80"
        className="pointer-events-none absolute size-[18%]"
        style={{
          left: dart === 'idle' ? '108%' : '50%',
          top: dart === 'idle' ? '92%' : '14%',
          opacity: dart === 'idle' ? 0 : 1,
          transition: dart === 'fly' ? 'left 0.55s cubic-bezier(.2,.7,.3,1), top 0.55s cubic-bezier(.2,.7,.3,1), opacity 0.1s' : 'none',
          transform: dart === 'hit' ? 'rotate(-4deg)' : undefined,
        }}
        aria-hidden
      >
        <line x1="2" y1="2" x2="52" y2="52" stroke="#9aa7bd" strokeWidth="4" strokeLinecap="round" />
        <path d="M2 2 L12 6 L6 12 Z" fill="#495057" />
        <path d="M50 50 L78 56 L64 64 Z M50 50 L56 78 L64 64 Z" fill="#e8594a" stroke="#12213a" strokeWidth="1.5" />
      </svg>
      {dart === 'hit' && (
        <span className="animate-pop absolute left-1/2 top-[6%] -translate-x-1/2 text-[40px]" aria-hidden>
          💥
        </span>
      )}
    </div>
  );
}

// ═════════ 3. Máy gacha ═════════
export function Gacha({ pool, run, sound, duration, onDone }: GameProps) {
  const { now, elapsed } = useRunClock(run, pool);
  const timers = useTimers();
  const [phase, setPhase] = useState<'idle' | 'spin' | 'drop' | 'open'>('idle');
  const caps = useMemo(
    () =>
      pool.map((s, i) => ({
        s,
        color: SEG_COLORS[i % SEG_COLORS.length],
        base: { x: 18 + Math.random() * 64, y: 58 + Math.random() * 26 },
        a: 0.8 + Math.random() * 1.6,
        b: 0.8 + Math.random() * 1.6,
        p: Math.random() * 6.28,
      })),
    [pool],
  );
  useEffect(() => setPhase('idle'), [pool]);
  useEffect(() => {
    if (!run) return;
    timers.clear();
    setPhase('spin');
    const spinMs = Math.max(1500, duration * 1000 - 1200);
    let t = 0;
    while (t < spinMs) {
      t += 180;
      timers.add(() => sfx.tick(sound), t);
    }
    timers.add(() => {
      setPhase('drop');
      fx.whoosh(sound);
    }, spinMs);
    timers.add(() => {
      setPhase('open');
      sfx.pop(sound);
    }, spinMs + 900);
    timers.add(() => onDone(run.winner), spinMs + 1900);
  }, [run?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = pool.length;
  const cap = n <= 12 ? 13 : n <= 25 ? 10.5 : 8.5; // % đường kính vòm
  const spinning = phase === 'spin';
  const winId = run?.winner.studentId;
  const knob = spinning && elapsed !== null ? elapsed * 0.4 : 0;
  return (
    <div className="relative mx-auto aspect-[3/4] w-full max-w-[min(56vh,440px)]">
      {/* Thân máy */}
      <div className="absolute inset-x-[10%] bottom-0 top-[56%] rounded-t-[36px] rounded-b-2xl border-4 border-navy-950 bg-gradient-to-b from-coral-600 to-[#a8352a] shadow-2xl">
        <div className="absolute left-1/2 top-[14%] grid size-[30%] -translate-x-1/2 place-items-center rounded-full border-4 border-navy-950 bg-white" style={{ aspectRatio: '1' }}>
          <div className="h-[18%] w-[86%] rounded-full bg-sun-500" style={{ transform: `rotate(${knob}deg)` }} />
        </div>
        <div className="absolute bottom-[8%] left-1/2 h-[30%] w-[38%] -translate-x-1/2 rounded-xl border-4 border-navy-950 bg-navy-950/80" />
        <p className="absolute inset-x-0 bottom-[40%] text-center text-[12px] font-black uppercase tracking-widest text-sun-500">Gacha</p>
      </div>
      {/* Vòm kính */}
      <div className="absolute inset-x-[5%] top-0 aspect-square overflow-hidden rounded-full border-8 border-white/80 bg-gradient-to-br from-white/35 to-sky-100/10 shadow-inner">
        {caps.map((c, i) => {
          if ((phase === 'drop' || phase === 'open') && c.s.studentId === winId) return null;
          let x = c.base.x + Math.sin(now * c.a + c.p) * 1.2;
          let y = c.base.y + Math.cos(now * c.b + c.p) * 1.2;
          if (spinning) {
            x = 50 + 33 * Math.sin(now * 3.2 * c.a + c.p);
            y = 50 + 33 * Math.cos(now * 2.7 * c.b + c.p * 1.3);
          }
          return (
            <div
              key={c.s.studentId}
              className="absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-navy-950 text-[11px] font-black text-navy-950"
              style={{ left: `${x}%`, top: `${y}%`, width: `${cap}%`, aspectRatio: '1', background: `linear-gradient(${c.color} 50%, #fff 50%)` }}
            >
              {num(c.s, i)}
            </div>
          );
        })}
        <span className="absolute left-[18%] top-[12%] h-[22%] w-[10%] rotate-[25deg] rounded-full bg-white/50" aria-hidden />
      </div>
      {/* Viên rơi ra + mở */}
      {(phase === 'drop' || phase === 'open') && run && (
        <div className="absolute left-1/2 top-[86%] z-10 -translate-x-1/2 -translate-y-1/2" style={{ animation: 'gacha-drop 0.8s cubic-bezier(.3,1.4,.5,1)' }}>
          <style>{`@keyframes gacha-drop{0%{transform:translate(-50%,-260%)}100%{transform:translate(-50%,-50%)}}`}</style>
          {phase === 'drop' ? (
            <div className="size-16 rounded-full border-4 border-navy-950" style={{ background: `linear-gradient(${SEG_COLORS[pool.findIndex((s) => s.studentId === winId) % SEG_COLORS.length]} 50%, #fff 50%)` }} />
          ) : (
            <div className="animate-pop whitespace-nowrap rounded-2xl border-4 border-sun-500 bg-white px-4 py-2 text-center text-[20px] font-black text-navy-900 shadow-2xl">
              🎉 {run.winner.fullName}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ═════════ 4. Ếch nhảy lá sen ═════════
export function Frog({ pool, run, sound, duration, onDone }: GameProps) {
  const spots = useMemo(() => scatter(pool.length, 1.9, { x0: 6, x1: 94, y0: 12, y1: 90 }), [pool]);
  const [at, setAt] = useState(-1);
  const [hopMs, setHopMs] = useState(250);
  const [hopKey, setHopKey] = useState(0);
  const [landed, setLanded] = useState(false);
  const timers = useTimers();
  useEffect(() => {
    setAt(-1);
    setLanded(false);
  }, [pool]);
  useEffect(() => {
    if (!run) return;
    timers.clear();
    setLanded(false);
    const steps = Math.max(5, Math.min(60, Math.round(duration * 3)));
    const times = slowTimes(steps, duration * 1000, 700);
    const w = pool.findIndex((s) => s.studentId === run.winner.studentId);
    let prev = -1;
    times.forEach((t, i) => {
      let idx = w;
      if (i < steps - 1) {
        do idx = Math.floor(Math.random() * pool.length);
        while (pool.length > 1 && (idx === prev || (i === steps - 2 && idx === w)));
      }
      prev = idx;
      const gap = i ? t - times[i - 1] : t;
      timers.add(() => {
        setHopMs(Math.min(450, Math.max(120, gap * 0.8)));
        setAt(idx);
        setHopKey((k) => k + 1);
        fx.hop(sound);
      }, t);
    });
    timers.add(() => {
      setLanded(true);
      sfx.splash(sound);
    }, duration * 1000 + 300);
    timers.add(() => onDone(run.winner), duration * 1000 + 1200);
  }, [run?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = pool.length;
  const pad = n <= 12 ? 'w-[96px] h-[70px] text-[13px]' : n <= 25 ? 'w-[78px] h-[56px] text-[11.5px]' : 'w-[62px] h-[44px] text-[10px]';
  const frog = n <= 12 ? 'text-[46px]' : n <= 25 ? 'text-[38px]' : 'text-[30px]';
  const p = at >= 0 ? spots[at] : { x: 50, y: 100 };
  return (
    <div className="relative mx-auto h-[min(64vh,520px)] w-full max-w-6xl overflow-hidden rounded-2xl border-4 border-white/20 bg-[radial-gradient(circle_at_30%_20%,#5fc3e4,#1f6fb2_70%,#164e7d)] shadow-xl">
      <style>{`@keyframes frog-hop{0%{transform:translate(-50%,-70%) scale(1)}45%{transform:translate(-50%,-110%) scale(1.25)}100%{transform:translate(-50%,-70%) scale(1)}}@keyframes ripple{to{transform:translate(-50%,-50%) scale(2.6);opacity:0}}`}</style>
      {pool.map((s, i) => (
        <div
          key={s.studentId}
          className={cn('absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[50%] border-2 border-[#2b7a3d] bg-gradient-to-br from-[#7bd389] to-[#3aa55a] px-1 text-center font-bold leading-tight text-white shadow-md', pad, landed && at === i && 'ring-4 ring-sun-500')}
          style={{ left: `${spots[i].x}%`, top: `${spots[i].y}%`, clipPath: 'polygon(0 0, 46% 0, 50% 45%, 54% 0, 100% 0, 100% 100%, 0 100%)' }}
        >
          <span className="max-w-full truncate px-1 drop-shadow">
            {num(s, i)}. {given(s)}
          </span>
        </div>
      ))}
      {landed && at >= 0 && <span className="absolute size-24 rounded-full border-4 border-white/70" style={{ left: `${p.x}%`, top: `${p.y}%`, animation: 'ripple 0.9s ease-out forwards' }} aria-hidden />}
      <span
        key={hopKey}
        className={cn('absolute z-10 leading-none drop-shadow-lg', frog)}
        style={{
          left: `${p.x}%`,
          top: `${p.y}%`,
          transform: 'translate(-50%,-70%)',
          transition: `left ${hopMs}ms ease-out, top ${hopMs}ms ease-out`,
          animation: at >= 0 ? `frog-hop ${hopMs}ms ease-out` : undefined,
        }}
        aria-hidden
      >
        🐸
      </span>
    </div>
  );
}

// ═════════ 5. Trứng nở ═════════
const EGG = 'M30 2 C52 2 58 40 58 50 C58 66 46 74 30 74 C14 74 2 66 2 50 C2 40 8 2 30 2 Z';
const EGG_BOTTOM = 'M2 44 L10 48 L16 41 L22 48 L28 41 L34 48 L40 41 L46 48 L52 41 L58 46 L58 50 C58 66 46 74 30 74 C14 74 2 66 2 50 Z';
const EGG_TOP = 'M2 44 L10 48 L16 41 L22 48 L28 41 L34 48 L40 41 L46 48 L52 41 L58 46 C58 30 52 2 30 2 C8 2 2 30 2 44 Z';
export function Eggs({ pool, run, sound, duration, onDone }: GameProps) {
  const [crack, setCrack] = useState<Record<string, number>>({});
  const [hatched, setHatched] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);
  const timers = useTimers();
  const tint = useMemo(() => pool.map((_, i) => ['#fff4d6', '#e7f5ff', '#fff0f6', '#ebfbee', '#f3f0ff', '#fff4e6'][i % 6]), [pool]);
  useEffect(() => {
    setCrack({});
    setHatched(null);
    setShaking(false);
  }, [pool]);
  useEffect(() => {
    if (!run) return;
    timers.clear();
    setCrack({});
    setHatched(null);
    setShaking(true);
    const w = run.winner.studentId;
    const others = pool.filter((s) => s.studentId !== w).map((s) => s.studentId);
    const steps = Math.max(6, Math.min(80, Math.round(pool.length * 1.3 + 6)));
    const times = slowTimes(steps, duration * 1000, 600);
    const level: Record<string, number> = {};
    // Trứng của người được chọn nứt 2 lần (40% và 75% thời gian) rồi nở; trứng khác nứt tối đa 2 lần, không nở
    times.forEach((t, i) => {
      if (i === steps - 1) return;
      let id: string;
      if (i === Math.floor(steps * 0.4) || i === Math.floor(steps * 0.75)) id = w;
      else {
        const can = others.filter((o) => (level[o] ?? 0) < 2);
        if (!can.length) return;
        id = can[Math.floor(Math.random() * can.length)];
      }
      level[id] = Math.min(2, (level[id] ?? 0) + 1);
      const snap = { ...level };
      timers.add(() => {
        setCrack(snap);
        fx.crack(sound);
      }, t);
    });
    timers.add(() => {
      setShaking(false);
      setHatched(w);
      sfx.pop(sound);
    }, duration * 1000 + 250);
    timers.add(() => onDone(run.winner), duration * 1000 + 1400);
  }, [run?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = pool.length;
  const size = n <= 12 ? 84 : n <= 25 ? 66 : 52;
  return (
    <div className="flex flex-wrap justify-center gap-x-3 gap-y-4 rounded-2xl bg-[radial-gradient(circle,#f2b63233,transparent_70%)] py-3">
      <style>{`@keyframes egg-wob{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}@keyframes egg-wob2{0%,100%{transform:rotate(-10deg)}50%{transform:rotate(10deg)}}@keyframes chick{0%{transform:translateY(30%) scale(.4)}100%{transform:translateY(-10%) scale(1)}}`}</style>
      {pool.map((s, i) => {
        const lv = crack[s.studentId] ?? 0;
        const isHatched = hatched === s.studentId;
        return (
          <div key={s.studentId} className="flex flex-col items-center" style={{ width: size + 12 }}>
            <div
              className="relative"
              style={{
                width: size,
                height: size * 1.25,
                animation: shaking && !isHatched ? `${lv >= 2 ? 'egg-wob2' : 'egg-wob'} ${lv >= 2 ? 0.25 : 0.6 + (i % 5) * 0.08}s ease-in-out infinite` : undefined,
                transformOrigin: '50% 90%',
              }}
            >
              <svg viewBox="0 0 60 76" className="absolute inset-0 size-full overflow-visible" aria-hidden>
                {isHatched ? (
                  <>
                    <path d={EGG_BOTTOM} fill={tint[i]} stroke="#12213a" strokeWidth="2" />
                    <path d={EGG_TOP} fill={tint[i]} stroke="#12213a" strokeWidth="2" transform="translate(-14 -30) rotate(-28 30 40)" />
                  </>
                ) : (
                  <>
                    <path d={EGG} fill={tint[i]} stroke="#12213a" strokeWidth="2" />
                    <circle cx="20" cy="30" r="3" fill="#12213a22" />
                    <circle cx="40" cy="52" r="4" fill="#12213a22" />
                    {lv >= 1 && <path d="M8 40 L16 35 L21 42 L28 34 L33 41" stroke="#12213a" strokeWidth="2" fill="none" strokeLinejoin="round" />}
                    {lv >= 2 && <path d="M33 41 L39 34 L44 42 L52 36 M28 34 L30 24 M44 42 L46 52" stroke="#12213a" strokeWidth="2" fill="none" strokeLinejoin="round" />}
                  </>
                )}
              </svg>
              {isHatched && (
                <span className="absolute inset-x-0 top-[18%] text-center leading-none" style={{ fontSize: size * 0.62, animation: 'chick 0.5s cubic-bezier(.3,1.6,.5,1) forwards' }} aria-hidden>
                  🐥
                </span>
              )}
            </div>
            <span className={cn('mt-1 max-w-full truncate rounded-full px-1.5 text-[11.5px] font-bold', isHatched ? 'bg-sun-500 text-navy-950' : 'text-white')}>
              {num(s, i)}. {given(s)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ═════════ 6. Chuyền bom ═════════
export function HotPotato({ pool, run, sound, duration, onDone }: GameProps) {
  const [holder, setHolder] = useState(-1);
  const [boom, setBoom] = useState(false);
  const [fuse, setFuse] = useState(1);
  const timers = useTimers();
  const anim = useAnim();
  useEffect(() => {
    setHolder(-1);
    setBoom(false);
    setFuse(1);
  }, [pool]);
  useEffect(() => {
    if (!run) return;
    timers.clear();
    setBoom(false);
    const n = pool.length;
    const w = pool.findIndex((s) => s.studentId === run.winner.studentId);
    const s0 = Math.floor(Math.random() * n);
    const base = Math.max(n, Math.round(duration * 6));
    const S = base + ((((w - s0 - base) % n) + n) % n);
    const raw = Array.from({ length: S }, (_, i) => 1 + Math.random() * 0.35 + (i > S - 7 ? (i - (S - 7)) * 0.7 : 0));
    const k = (duration * 1000) / raw.reduce((a, b) => a + b, 0);
    setHolder(s0);
    let t = 0;
    raw.forEach((r, i) => {
      t += r * k;
      const idx = (s0 + i + 1) % n;
      timers.add(() => {
        setHolder(idx);
        sfx.tick(sound);
      }, t);
    });
    anim(duration * 1000, (p) => setFuse(1 - p), () => undefined);
    timers.add(() => {
      setBoom(true);
      fx.boom(sound);
    }, duration * 1000 + 150);
    timers.add(() => onDone(run.winner), duration * 1000 + 1300);
  }, [run?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = pool.length;
  const posOf = (i: number, r: number) => {
    const a = ((i / n) * 360 - 90) * (Math.PI / 180);
    return { x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a) };
  };
  const bomb = holder >= 0 ? posOf(holder, 30) : { x: 50, y: 50 };
  return (
    <div className={cn('relative mx-auto aspect-square w-full max-w-[min(74vh,580px)]', boom && 'animate-shake')}>
      <div className="absolute inset-[6%] rounded-full border-4 border-dashed border-white/20" />
      {pool.map((s, i) => {
        const p = posOf(i, 44);
        const hot = holder === i;
        return (
          <div
            key={s.studentId}
            className={cn(
              'absolute max-w-[22%] -translate-x-1/2 -translate-y-1/2 truncate rounded-full border-2 px-2 py-0.5 text-center font-bold transition-colors',
              n > 30 ? 'text-[10px]' : n > 16 ? 'text-[11.5px]' : 'text-[13.5px]',
              hot ? (boom ? 'border-coral-600 bg-coral-600 text-white' : 'border-sun-500 bg-sun-500 text-navy-950') : 'border-white/20 bg-white/10 text-white',
            )}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
          >
            {n > 24 ? `${num(s, i)} ${given(s)}` : `${num(s, i)}. ${shortName(s)}`}
          </div>
        );
      })}
      <div
        className="absolute z-10 -translate-x-1/2 -translate-y-1/2 leading-none"
        style={{ left: `${bomb.x}%`, top: `${bomb.y}%`, transition: 'left 0.12s ease-out, top 0.12s ease-out', fontSize: boom ? 110 : 54 }}
        aria-hidden
      >
        {boom ? '💥' : '💣'}
      </div>
      {/* Dây cháy chậm */}
      <div className="absolute left-1/2 top-1/2 w-[34%] -translate-x-1/2 -translate-y-1/2 text-center">
        {!boom && holder >= 0 && (
          <>
            <div className="h-3 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-gradient-to-r from-sun-500 to-coral-600" style={{ width: `${fuse * 100}%` }} />
            </div>
            <p className="mt-1 text-[12px] text-white/70">Dây cháy… 🔥</p>
          </>
        )}
      </div>
    </div>
  );
}

// ═════════ 7. Máy gắp thú ═════════
const TOYS = ['🧸', '🐻', '🐰', '🐼', '🦊', '🐱', '🐶', '🐨', '🐯', '🐷', '🐵', '🦁', '🐮', '🐹'];
export function Claw({ pool, run, sound, duration, onDone }: GameProps) {
  const { now, elapsed } = useRunClock(run, pool);
  const timers = useTimers();
  const spots = useMemo(() => scatter(pool.length, 2.6, { x0: 22, x1: 95, y0: 60, y1: 90 }), [pool]);
  const D = duration * 1000;
  useEffect(() => {
    if (!run) return;
    timers.clear();
    for (let t = 300; t < D * 0.55; t += 350) timers.add(() => sfx.tick(sound), t);
    timers.add(() => sfx.beep(sound, 330), D * 0.7);
    timers.add(() => fx.whack(sound), D * 0.85);
    timers.add(() => sfx.pop(sound), D + 750);
    timers.add(() => onDone(run.winner), D + 1300);
  }, [run?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const wi = run ? pool.findIndex((s) => s.studentId === run.winner.studentId) : -1;
  const target = wi >= 0 ? spots[wi] : null;
  let x = 50 + Math.sin(now * 0.8) * 4;
  let y = 8;
  let closed = false;
  let carry: { x: number; y: number } | null = null;
  let dropped = false;
  if (elapsed !== null && target) {
    const e = elapsed;
    const wander = (t: number) => 55 + 36 * Math.sin(t / 380) * Math.cos(t / 910);
    if (e < D * 0.55) x = wander(e);
    else if (e < D * 0.7) x = wander(D * 0.55) + (target.x - wander(D * 0.55)) * easeInOut((e - D * 0.55) / (D * 0.15));
    else x = target.x;
    if (e >= D * 0.7 && e < D * 0.85) y = 8 + (target.y - 14 - 8) * easeInOut((e - D * 0.7) / (D * 0.15));
    else if (e >= D * 0.85 && e < D) {
      closed = true;
      y = target.y - 14 + (8 - (target.y - 14)) * easeInOut((e - D * 0.85) / (D * 0.15));
      carry = { x, y: y + 13 };
    } else if (e >= D) {
      closed = e < D + 700;
      const p = Math.min(1, (e - D) / 650);
      x = target.x + (9 - target.x) * easeInOut(p);
      y = 8;
      carry = e < D + 700 ? { x, y: y + 13 } : null;
      dropped = e >= D + 700;
    }
  }
  const n = pool.length;
  const toy = n <= 12 ? 'text-[44px]' : n <= 25 ? 'text-[34px]' : 'text-[27px]';
  return (
    <div className="relative mx-auto h-[min(64vh,520px)] w-full max-w-5xl overflow-hidden rounded-2xl border-8 border-grape-600 bg-gradient-to-b from-[#e7f5ff] to-[#f3f0ff] shadow-2xl">
      <div className="absolute inset-x-0 top-0 h-3 bg-navy-900" />
      <div className="absolute inset-x-0 top-3 h-1.5 bg-[#adb5bd]" />
      {/* Lối ra */}
      <div className="absolute bottom-0 left-0 top-[52%] w-[18%] border-r-4 border-grape-600 bg-navy-900/80">
        <p className="mt-2 text-center text-[11px] font-black uppercase tracking-wider text-sun-500">Lối ra</p>
        {dropped && run && <p className="animate-pop mt-4 px-1 text-center text-[13px] font-bold text-white">🎁 {run.winner.fullName}</p>}
      </div>
      <div className="absolute bottom-0 left-[18%] right-0 h-[16%] bg-[#ffd8a8]" />
      {pool.map((s, i) => {
        if (carry && i === wi) return null;
        if (dropped && i === wi) return null;
        return (
          <div key={s.studentId} className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center" style={{ left: `${spots[i].x}%`, top: `${spots[i].y}%` }}>
            <span className={cn('leading-none drop-shadow', toy)} aria-hidden>
              {TOYS[i % TOYS.length]}
            </span>
            <span className="whitespace-nowrap rounded-full bg-white/90 px-1 text-[10.5px] font-bold text-navy-900">
              {num(s, i)} {given(s)}
            </span>
          </div>
        );
      })}
      {/* Dây + càng gắp */}
      <div className="absolute top-[3%] z-10 w-1 -translate-x-1/2 bg-[#495057]" style={{ left: `${x}%`, height: `${y - 3}%` }} />
      <svg viewBox="0 0 60 50" className="absolute z-10 w-[64px] -translate-x-1/2" style={{ left: `${x}%`, top: `${y}%` }} aria-hidden>
        <rect x="20" y="0" width="20" height="12" rx="3" fill="#495057" />
        <path d={closed ? 'M24 10 Q14 26 26 40' : 'M22 10 Q2 24 10 42'} stroke="#495057" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d={closed ? 'M36 10 Q46 26 34 40' : 'M38 10 Q58 24 50 42'} stroke="#495057" strokeWidth="5" fill="none" strokeLinecap="round" />
      </svg>
      {carry && wi >= 0 && (
        <div className="absolute z-[9] flex -translate-x-1/2 flex-col items-center" style={{ left: `${carry.x}%`, top: `${carry.y}%` }}>
          <span className={cn('leading-none', toy)} aria-hidden>
            {TOYS[wi % TOYS.length]}
          </span>
          <span className="whitespace-nowrap rounded-full bg-sun-500 px-1.5 text-[11px] font-bold text-navy-950">{given(pool[wi])}</span>
        </div>
      )}
    </div>
  );
}

// ═════════ 8. Đập chuột chũi ═════════
export function Moles({ pool, run, sound, duration, onDone }: GameProps) {
  const [up, setUp] = useState<string[]>([]);
  const [hit, setHit] = useState<string | null>(null);
  const timers = useTimers();
  useEffect(() => {
    setUp([]);
    setHit(null);
  }, [pool]);
  useEffect(() => {
    if (!run) return;
    timers.clear();
    setHit(null);
    const steps = Math.max(8, Math.min(90, Math.round(duration * 4.5)));
    const times = slowTimes(steps, duration * 1000, 450);
    const ids = pool.map((s) => s.studentId);
    times.forEach((t, i) => {
      const last = i === steps - 1;
      const pick = () => ids[Math.floor(Math.random() * ids.length)];
      let ups = last ? [run.winner.studentId] : [pick()];
      if (!last && ids.length > 3 && Math.random() < 0.3) ups.push(pick());
      if (!last && i === steps - 2) ups = ups.filter((u) => u !== run.winner.studentId);
      timers.add(() => {
        setUp(ups);
        tone(300 + Math.random() * 200, 0.05, 'triangle', 0.05);
      }, t);
    });
    timers.add(() => {
      setHit(run.winner.studentId);
      fx.whack(sound);
    }, duration * 1000 + 450);
    timers.add(() => onDone(run.winner), duration * 1000 + 1400);
  }, [run?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = pool.length;
  const cols = n <= 9 ? 'grid-cols-3' : n <= 16 ? 'grid-cols-4' : n <= 30 ? 'grid-cols-5 sm:grid-cols-6' : 'grid-cols-6 sm:grid-cols-8';
  const mole = n <= 16 ? 'text-[44px]' : n <= 30 ? 'text-[34px]' : 'text-[28px]';
  return (
    <div className={cn('grid gap-2 rounded-2xl bg-gradient-to-b from-[#8ce99a] to-[#51cf66] p-3 sm:gap-3', cols)}>
      {pool.map((s, i) => {
        const isUp = up.includes(s.studentId) || hit === s.studentId;
        const isHit = hit === s.studentId;
        return (
          <div key={s.studentId} className="flex min-w-0 flex-col items-center">
            <div className="relative h-[60px] w-full max-w-[110px] overflow-hidden sm:h-[72px]">
              <span
                className={cn('absolute inset-x-0 text-center leading-none transition-transform duration-150', mole)}
                style={{ bottom: 6, transform: isUp ? 'translateY(0)' : 'translateY(110%)' }}
                aria-hidden
              >
                {isHit ? '😵' : '🐹'}
              </span>
              <div className="absolute inset-x-[6%] bottom-0 h-[30%] rounded-[50%] bg-[#5c3d2e] shadow-[inset_0_6px_8px_rgb(0_0_0/0.5)]" />
              {isHit && (
                <span className="animate-pop absolute right-0 top-0 text-[34px]" style={{ transform: 'rotate(-30deg)' }} aria-hidden>
                  🔨
                </span>
              )}
              {isHit && (
                <span className="absolute left-1 top-1 animate-pulse text-[18px]" aria-hidden>
                  💫
                </span>
              )}
            </div>
            <span className={cn('mt-0.5 max-w-full truncate rounded-full px-1.5 text-[11.5px] font-bold', isHit ? 'bg-sun-500 text-navy-950' : 'text-navy-950')}>
              {num(s, i)}. {given(s)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ═════════ 9. Đèn pin trong đêm ═════════
export function Spotlight({ pool, run, sound, duration, onDone }: GameProps) {
  const { now, elapsed } = useRunClock(run, pool);
  const spots = useMemo(() => scatter(pool.length, 2, { x0: 8, x1: 92, y0: 12, y1: 88 }), [pool]);
  const [path, setPath] = useState<{ x: number; y: number; t: number }[]>([]);
  const [found, setFound] = useState<string | null>(null);
  const timers = useTimers();
  useEffect(() => {
    setPath([]);
    setFound(null);
  }, [pool]);
  useEffect(() => {
    if (!run) return;
    timers.clear();
    setFound(null);
    const K = Math.max(4, Math.min(40, Math.round(duration * 1.6)));
    const times = slowTimes(K, duration * 1000, 900);
    const w = pool.findIndex((s) => s.studentId === run.winner.studentId);
    const pts = times.map((t, i) => {
      const idx = i === K - 1 ? w : Math.floor(Math.random() * pool.length);
      return { ...spots[idx], t };
    });
    setPath([{ x: 50, y: 50, t: 0 }, ...pts]);
    pts.forEach((p) => timers.add(() => sfx.tick(sound), p.t));
    timers.add(() => {
      setFound(run.winner.studentId);
      sfx.beep(sound, 990);
    }, duration * 1000 + 100);
    timers.add(() => onDone(run.winner), duration * 1000 + 1200);
  }, [run?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  let sx = 50 + 30 * Math.sin(now * 0.5);
  let sy = 50 + 25 * Math.sin(now * 0.37 + 1);
  if (elapsed !== null && path.length > 1) {
    const e = elapsed;
    let k = path.findIndex((p) => p.t > e);
    if (k === -1) k = path.length - 1;
    const a = path[Math.max(0, k - 1)];
    const b = path[k];
    const f = b.t > a.t ? Math.min(1, (e - a.t) / (b.t - a.t)) : 1;
    sx = a.x + (b.x - a.x) * easeInOut(f);
    sy = a.y + (b.y - a.y) * easeInOut(f);
  }
  const n = pool.length;
  const radius = found ? 70 : n <= 16 ? 110 : 90;
  return (
    <div className="relative mx-auto h-[min(64vh,520px)] w-full max-w-6xl overflow-hidden rounded-2xl border-4 border-white/10 bg-[#141c38] shadow-xl">
      {pool.map((s, i) => (
        <div
          key={s.studentId}
          className={cn(
            'absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg px-2 py-1 text-center font-bold transition-transform duration-300',
            n <= 16 ? 'text-[18px]' : n <= 30 ? 'text-[14px]' : 'text-[12px]',
            found === s.studentId ? 'scale-150 bg-sun-500 text-navy-950' : 'text-white',
          )}
          style={{ left: `${spots[i].x}%`, top: `${spots[i].y}%` }}
        >
          {num(s, i)}. {n > 24 ? given(s) : shortName(s)}
        </div>
      ))}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: `radial-gradient(circle at ${sx}% ${sy}%, rgb(255 244 200 / 0.18) 0, rgb(255 244 200 / 0.06) ${radius}px, rgb(5 8 20 / 0.94) ${radius + 30}px)`, transition: 'background 0.05s' }}
      />
      <span className="absolute bottom-2 left-3 text-[30px]" style={{ transform: `rotate(${Math.atan2(sy - 95, sx - 3) * (180 / Math.PI) + 45}deg)` }} aria-hidden>
        🔦
      </span>
    </div>
  );
}

// ═════════ 10. Tàu về ga ═════════
export function Train({ pool, run, sound, duration, onDone }: GameProps) {
  const box = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(24);
  const [order, setOrder] = useState<OralStudent[]>(pool);
  const [arrived, setArrived] = useState<string | null>(null);
  const anim = useAnim();
  const timers = useTimers();
  const n = pool.length;
  const W = n <= 20 ? 140 : 116;
  const E = 120; // đầu máy
  useEffect(() => {
    setOrder(pool);
    setX(24);
    setArrived(null);
  }, [pool]);
  useEffect(() => {
    if (!run) return;
    timers.clear();
    setArrived(null);
    let o = shuffle(pool);
    const wi = o.findIndex((s) => s.studentId === run.winner.studentId);
    const min = Math.min(3, o.length - 1);
    if (wi < min) [o[wi], o[min]] = [o[min], o[wi]];
    o = [...o];
    setOrder(o);
    const k = o.findIndex((s) => s.studentId === run.winner.studentId);
    const width = box.current?.clientWidth ?? 800;
    const from = width + 20;
    const to = width / 2 - (E + k * W + W / 2);
    let lastCar = 0;
    anim(
      duration * 1000,
      (p) => {
        const v = from + (to - from) * p;
        setX(v);
        const car = Math.floor((from - v) / W);
        if (car !== lastCar) {
          lastCar = car;
          fx.chug(sound);
        }
      },
      () => {
        setArrived(run.winner.studentId);
        fx.bell(sound);
        timers.add(() => onDone(run.winner), 1100);
      },
    );
  }, [run?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={box} className="relative mx-auto h-[300px] w-full max-w-6xl overflow-hidden rounded-2xl border-4 border-white/20 bg-gradient-to-b from-[#a5d8ff] to-[#e7f5ff] shadow-xl">
      {/* Nhà ga */}
      <div className="absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-lg border-4 border-navy-950 bg-sun-500 px-4 py-1 text-[16px] font-black text-navy-950 shadow">🚉 GA LÊN BẢNG</div>
      <div className="absolute left-1/2 top-[52px] h-[120px] w-1 -translate-x-1/2 bg-navy-950/40" aria-hidden />
      <div className="absolute inset-x-0 bottom-0 h-[70px] bg-[#adb5bd]" />
      <div className="absolute inset-x-0 bottom-[46px] h-2 bg-[#495057]" />
      <div className="absolute inset-x-0 bottom-[36px] h-[10px] bg-[repeating-linear-gradient(90deg,#6b4f3a_0_14px,transparent_14px_34px)]" />
      {/* Đoàn tàu */}
      <div className="absolute bottom-[54px] flex items-end" style={{ transform: `translateX(${x}px)`, willChange: 'transform' }}>
        <div className="relative flex h-[110px] shrink-0 items-end justify-center" style={{ width: E }}>
          <span className="text-[96px] leading-none" aria-hidden>
            🚂
          </span>
        </div>
        {order.map((s, i) => {
          const win = arrived === s.studentId;
          return (
            <div key={s.studentId} className="relative mx-[3px] shrink-0" style={{ width: W - 6 }}>
              <div
                className={cn('flex h-[78px] flex-col items-center justify-center rounded-lg border-4 border-navy-950 px-1 text-center shadow-md', win && 'ring-4 ring-sun-500')}
                style={{ background: win ? '#f2b632' : SEG_COLORS[i % SEG_COLORS.length] }}
              >
                <span className="text-[11px] font-bold text-white/90 drop-shadow">STT {num(s, pool.indexOf(s))}</span>
                <span className={cn('max-w-full truncate text-[15px] font-black drop-shadow', win ? 'text-navy-950' : 'text-white')}>{shortName(s)}</span>
              </div>
              <div className="absolute -bottom-3 left-3 size-6 rounded-full border-4 border-navy-950 bg-[#868e96]" />
              <div className="absolute -bottom-3 right-3 size-6 rounded-full border-4 border-navy-950 bg-[#868e96]" />
            </div>
          );
        })}
      </div>
    </div>
  );
}

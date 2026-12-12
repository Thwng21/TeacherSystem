'use client';

/** Thêm trò chọn học sinh: đua vịt, nổ bóng bay, câu cá, gieo xúc xắc số thứ tự. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import type { OralStudent } from './api';
import { easeOut, SEG_COLORS, sfx, shortName, type GameProps } from './games';

export const shuffle = <T,>(a: T[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

export function useTimers() {
  const ref = useRef<number[]>([]);
  useEffect(() => () => ref.current.forEach(clearTimeout), []);
  return {
    add: (fn: () => void, ms: number) => ref.current.push(window.setTimeout(fn, ms)),
    clear: () => {
      ref.current.forEach(clearTimeout);
      ref.current = [];
    },
  };
}

/** Vòng lặp khung hình liên tục; trả về số giây kể từ khi gắn. */
export function useClock(active = true) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t0 = performance.now();
    let id = 0;
    const loop = (t: number) => {
      setNow((t - t0) / 1000);
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [active]);
  return now;
}

// ───────── 1. Đua vịt ─────────
const DUCK_COLORS = ['#ffd43b', '#ff6b6b', '#4dabf7', '#69db7c', '#b197fc', '#ffa94d', '#f783ac', '#38d9a9', '#ffffff', '#a9e34b', '#74c0fc', '#e599f7'];

/** Vịt nhìn ngang, quay mặt sang phải (hướng về đích), số thứ tự in trên mình. */
function DuckSvg({ color, size, label }: { color: string; size: number; label: string }) {
  const stroke = '#12213a';
  return (
    <svg width={size} height={size * 0.78} viewBox="0 0 100 78" aria-hidden className="overflow-visible">
      {/* bóng nước */}
      <ellipse cx="46" cy="70" rx="40" ry="5" fill="rgb(0 0 0 / 0.18)" />
      {/* đuôi */}
      <path d="M14 46 L2 30 L22 40 Z" fill={color} stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
      {/* thân */}
      <ellipse cx="44" cy="52" rx="34" ry="19" fill={color} stroke={stroke} strokeWidth="2.5" />
      {/* cổ + đầu */}
      <path d="M62 44 Q64 30 70 26" stroke={color} strokeWidth="14" strokeLinecap="round" fill="none" />
      <circle cx="72" cy="24" r="15" fill={color} stroke={stroke} strokeWidth="2.5" />
      <path d="M58 42 Q62 34 61 28" stroke={stroke} strokeWidth="2.5" fill="none" />
      {/* mỏ */}
      <path d="M84 20 Q99 22 98 27 Q92 32 84 30 Z" fill="#ff922b" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
      {/* mắt + má */}
      <circle cx="76" cy="19" r="3.4" fill={stroke} />
      <circle cx="77.2" cy="17.8" r="1.2" fill="#fff" />
      <circle cx="73" cy="28" r="3" fill="#ff8787" opacity="0.6" />
      {/* cánh */}
      <path d="M26 48 Q42 34 58 47 Q44 62 26 48 Z" fill="rgb(0 0 0 / 0.13)" stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
      {/* số thứ tự trên mình */}
      <circle cx="40" cy="57" r="9" fill="#fff" stroke={stroke} strokeWidth="1.8" />
      <text x="40" y="57.5" textAnchor="middle" dominantBaseline="middle" fontSize={label.length > 1 ? 10 : 12} fontWeight="800" fill={stroke}>
        {label}
      </text>
    </svg>
  );
}

export function DuckRace({ pool, run, sound, duration, onDone }: GameProps) {
  const [pos, setPos] = useState<number[]>(() => pool.map(() => 0));
  const [count, setCount] = useState<number | null>(null);
  const [winnerId, setWinnerId] = useState<string | null>(null);
  const timers = useTimers();
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  // Danh sách đổi (sau khi gọi xong một em) → xếp lại vạch xuất phát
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
    // Mỗi con vịt có 8 chặng tốc độ ngẫu nhiên → có lúc vượt lên, có lúc tụt lại
    const K = 8;
    const rival = Math.floor(Math.random() * pool.length);
    const plans = pool.map((s, i) => {
      const final = s.studentId === run.winner.studentId ? 1 : i === rival ? 0.95 + Math.random() * 0.03 : 0.62 + Math.random() * 0.32;
      const inc = Array.from({ length: K }, () => 0.35 + Math.random() * 1.3);
      const sum = inc.reduce((a, b) => a + b, 0);
      const cum = [0];
      inc.forEach((v) => cum.push(cum[cum.length - 1] + (v / sum) * final));
      return cum;
    });
    const at = (cum: number[], t: number) => {
      const k = Math.min(K - 1, Math.floor(t * K));
      const f = t * K - k;
      return cum[k] + (cum[k + 1] - cum[k]) * f;
    };
    [3, 2, 1].forEach((n, i) =>
      timers.add(() => {
        setCount(n);
        sfx.beep(sound, 520);
      }, i * 750),
    );
    timers.add(() => {
      setCount(0);
      sfx.beep(sound, 1040);
      const start = performance.now();
      let lastQuack = 0;
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / (duration * 1000));
        setPos(plans.map((c) => at(c, t)));
        if (now - lastQuack > 650) {
          lastQuack = now;
          sfx.quack(sound);
        }
        if (t < 1) raf.current = requestAnimationFrame(step);
        else {
          setCount(null);
          setWinnerId(run.winner.studentId);
          timers.add(() => onDone(run.winner), 900);
        }
      };
      raf.current = requestAnimationFrame(step);
    }, 2250);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.nonce]);

  const n = pool.length;
  // Vịt to; lớp càng đông thì nhỏ bớt một chút để còn nhìn thấy nhau
  const size = n <= 8 ? 120 : n <= 20 ? 104 : n <= 32 ? 92 : 80;
  // Lệch dọc nhẹ để vịt chồng lên nhau trông tự nhiên (vẫn chung một đường đua)
  const lift = useMemo(() => pool.map((_, i) => ((i * 37) % 23) - 11), [pool]);
  const bob = useMemo(() => pool.map(() => ({ d: 0.7 + Math.random() * 0.6, delay: -Math.random() })), [pool]);
  const leader = pos.length ? pos.indexOf(Math.max(...pos)) : -1;
  const racing = pos.some((p) => p > 0);

  return (
    <div className="relative mx-auto w-full max-w-6xl">
      <style>{`@keyframes duck-bob{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-5px) rotate(2deg)}}@keyframes wave-x{to{background-position-x:60px}}`}</style>
      <p className={cn('mb-2 min-h-[28px] text-center text-[17px] font-bold text-white transition-opacity', racing && leader >= 0 ? 'opacity-100' : 'opacity-0')}>
        {winnerId ? '🏆 Về nhất: ' : '🥇 Dẫn đầu: '}
        <span className="text-sun-500">{leader >= 0 ? pool[leader]?.fullName : ''}</span>
      </p>
      <div className="relative overflow-hidden rounded-2xl border-4 border-white/20 shadow-xl" style={{ height: size + 150 }}>
        {/* Bầu trời + bờ cỏ */}
        <div className="absolute inset-x-0 top-0 h-[38%] bg-gradient-to-b from-[#bfe6ff] to-[#e8f6ff]" />
        <div className="absolute inset-x-0 top-[34%] h-[8%] bg-[#6cc070]" />
        {/* Mặt nước */}
        <div className="absolute inset-x-0 bottom-0 top-[40%] bg-gradient-to-b from-[#4fb3e8] to-[#1f6fb2]" />
        <div
          className="absolute inset-x-0 top-[40%] h-3 opacity-70"
          style={{ background: 'radial-gradient(circle at 15px -6px, transparent 14px, #ffffff 15px, transparent 17px) 0 0/30px 12px', animation: 'wave-x 2s linear infinite' }}
          aria-hidden
        />
        {/* Vạch xuất phát và vạch đích */}
        <div className="absolute bottom-0 left-3 top-[40%] w-1 bg-white/70" aria-hidden />
        <div className="absolute bottom-0 right-4 top-[22%] w-4 bg-[repeating-conic-gradient(#12213a_0_25%,#fff_0_50%)] bg-[length:16px_16px]" aria-hidden />
        <span className="absolute right-1 top-[8%] text-[28px]" aria-hidden>
          🏁
        </span>

        {pool.map((s, i) => {
          const p = pos[i] ?? 0;
          const lead = i === leader && racing;
          const win = winnerId === s.studentId;
          return (
            <div
              key={s.studentId}
              className="absolute flex flex-col items-center"
              style={{
                left: `calc(${p} * (100% - ${size + 24}px) + 4px)`,
                bottom: 18 + lift[i],
                width: size,
                zIndex: win ? 2000 : Math.round(p * 1000) + 1,
              }}
            >
              <span
                className={cn(
                  'mb-0.5 max-w-[150%] truncate whitespace-nowrap rounded-full px-2 py-0.5 text-[13px] font-bold leading-tight shadow',
                  win ? 'scale-125 bg-sun-500 text-navy-950' : lead ? 'bg-coral-600 text-white' : 'bg-white/95 text-navy-900',
                )}
              >
                {shortName(s)}
              </span>
              <div style={{ animation: `duck-bob ${bob[i]?.d ?? 1}s ${bob[i]?.delay ?? 0}s ease-in-out infinite` }} className={cn(lead && 'drop-shadow-[0_0_10px_rgb(242_182_50)]')}>
                <DuckSvg color={DUCK_COLORS[i % DUCK_COLORS.length]} size={size} label={String(s.studentNumber ?? i + 1)} />
              </div>
            </div>
          );
        })}
      </div>
      {count !== null && (
        <div className="pointer-events-none absolute inset-0 z-[3000] grid place-items-center">
          <span key={count} className="animate-pop font-serif text-[110px] font-black text-sun-500 drop-shadow-[0_6px_0_#12213a]">
            {count === 0 ? 'ĐUA!' : count}
          </span>
        </div>
      )}
    </div>
  );
}

// ───────── 2. Nổ bóng bay ─────────
export function Balloons({ pool, run, sound, duration, onDone }: GameProps) {
  const [popped, setPopped] = useState<Set<string>>(new Set());
  const [last, setLast] = useState<string | null>(null);
  const timers = useTimers();
  const bob = useMemo(() => pool.map(() => ({ d: 2 + Math.random() * 2, delay: -Math.random() * 3 })), [pool]);
  useEffect(() => {
    setPopped(new Set());
    setLast(null);
  }, [pool]);

  useEffect(() => {
    if (!run) return;
    timers.clear();
    setPopped(new Set());
    setLast(null);
    const losers = shuffle(pool.filter((s) => s.studentId !== run.winner.studentId));
    const L = losers.length;
    // Nhịp nổ: nhanh lúc đầu, chậm ở mấy quả cuối; co giãn cho vừa thời gian đã chọn
    const raw = losers.map((_, i) => {
      const remain = L - i;
      return remain <= 2 ? 1100 : remain <= 6 ? 450 : Math.max(70, 3000 / L);
    });
    const k = L ? (duration * 1000 - 400) / raw.reduce((a, b) => a + b, 0) : 1;
    let t = 400;
    losers.forEach((s, i) => {
      t += raw[i] * Math.max(0.15, k);
      timers.add(() => {
        setPopped((p) => new Set(p).add(s.studentId));
        sfx.pop(sound);
      }, t);
    });
    timers.add(() => setLast(run.winner.studentId), t + 300);
    timers.add(() => onDone(run.winner), t + 1300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.nonce]);

  const n = pool.length;
  const size = n <= 12 ? 'w-[88px] h-[104px] text-[14px]' : n <= 24 ? 'w-[70px] h-[84px] text-[12px]' : 'w-[56px] h-[68px] text-[10.5px]';
  return (
    <div className="flex flex-wrap justify-center gap-x-2 gap-y-4 py-2">
      <style>{`@keyframes bob{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-10px) rotate(3deg)}}@keyframes fly{to{transform:translateY(-40px) scale(1.25)}}`}</style>
      {pool.map((s, i) => {
        const gone = popped.has(s.studentId);
        const win = last === s.studentId;
        return (
          <div key={s.studentId} className="flex flex-col items-center" style={{ animation: win ? 'fly 0.8s ease-out forwards' : `bob ${bob[i]?.d ?? 3}s ${bob[i]?.delay ?? 0}s ease-in-out infinite` }}>
            <div className={cn('relative grid place-items-center transition-all duration-200', size, gone ? 'scale-150 opacity-0' : 'opacity-100')}>
              <div
                className="absolute inset-0 shadow-[inset_-8px_-10px_0_rgb(0_0_0/0.12)]"
                style={{ background: SEG_COLORS[i % SEG_COLORS.length], borderRadius: '50% 50% 48% 48% / 55% 55% 45% 45%' }}
              />
              <span className="absolute left-[22%] top-[14%] h-[22%] w-[14%] rounded-full bg-white/50" aria-hidden />
              <span className="relative max-w-[90%] break-words px-1 text-center font-bold leading-tight text-white drop-shadow">
                {s.studentNumber ?? i + 1}
                <br />
                {shortName(s).split(' ').pop()}
              </span>
              {gone && (
                <span className="absolute text-[28px]" aria-hidden>
                  💥
                </span>
              )}
            </div>
            <span className={cn('h-6 w-px bg-white/50 transition-opacity', gone && 'opacity-0')} aria-hidden />
          </div>
        );
      })}
    </div>
  );
}

// ───────── 3. Câu cá ─────────

const REEL = 1400;
const tri = (v: number) => {
  const m = ((v % 200) + 200) % 200;
  return m < 100 ? { x: m, right: true } : { x: 200 - m, right: false };
};
export function Fishing({ pool, run, sound, duration, onDone }: GameProps) {
  const now = useClock();
  const DESCEND = Math.max(1200, duration * 1000 - REEL);
  const fish = useMemo(
    () =>
      pool.map((s, i) => ({
        s,
        y: 30 + ((i * 37) % 62) + Math.random() * 4,
        x0: Math.random() * 200,
        speed: 5 + Math.random() * 9,
        emoji: ['🐟', '🐠', '🐡'][i % 3],
      })),
    [pool],
  );
  const [catchAt, setCatchAt] = useState<number | null>(null);
  const timers = useTimers();
  const nowRef = useRef(0);
  useEffect(() => {
    nowRef.current = now;
  }, [now]);

  useEffect(() => {
    setCatchAt(null);
  }, [pool]);
  useEffect(() => {
    if (!run) return;
    timers.clear();
    setCatchAt(nowRef.current);
    sfx.splash(sound);
    timers.add(() => {
      sfx.splash(sound);
      sfx.tick(sound);
    }, DESCEND);
    timers.add(() => onDone(run.winner), DESCEND + REEL + 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.nonce]);

  const fx = (f: (typeof fish)[number], t: number) => {
    const p = tri(f.x0 + f.speed * t);
    return { x: 5 + p.x * 0.88, right: p.right };
  };
  const win = run ? fish.find((f) => f.s.studentId === run.winner.studentId) : undefined;
  let hookX = 50;
  let hookY = 12;
  let winPos: { x: number; y: number } | null = null;
  if (catchAt !== null && win) {
    const el = (now - catchAt) * 1000;
    if (el < DESCEND) {
      const p = easeOut(el / DESCEND);
      const target = fx(win, now);
      hookX = 50 + (target.x - 50) * p;
      hookY = 12 + (win.y - 12) * p;
    } else {
      // Vị trí cá lúc lưỡi câu chạm tới (tính lại được, không cần lưu state)
      const cx = fx(win, catchAt + DESCEND / 1000).x;
      const p = Math.min(1, (el - DESCEND) / REEL);
      hookX = cx;
      hookY = win.y + (4 - win.y) * easeOut(p);
      winPos = { x: cx, y: hookY };
    }
  }
  const n = pool.length;
  const fs = n <= 12 ? 'text-[34px]' : n <= 25 ? 'text-[26px]' : 'text-[20px]';

  return (
    <div className="relative mx-auto h-[min(62vh,480px)] w-full max-w-5xl overflow-hidden rounded-2xl border-4 border-white/20 shadow-xl">
      <div className="absolute inset-x-0 top-0 h-[16%] bg-gradient-to-b from-[#bfe6ff] to-[#e8f6ff]" />
      <div className="absolute inset-x-0 bottom-0 top-[16%] bg-gradient-to-b from-[#3a9ad9] via-[#1f6fb2] to-[#12213a]" />
      <div className="absolute inset-x-0 top-[15%] h-3 bg-[radial-gradient(circle_at_10px_-4px,transparent_10px,#3a9ad9_11px)] bg-[length:20px_12px]" aria-hidden />
      <span className="absolute bottom-1 left-3 text-[30px]" aria-hidden>
        🌿
      </span>
      <span className="absolute bottom-1 right-6 text-[26px]" aria-hidden>
        🪸
      </span>
      {/* Thuyền + dây câu */}
      <span className="absolute top-[2%] z-20 -translate-x-1/2 text-[38px] transition-none" style={{ left: `${hookX}%` }} aria-hidden>
        🚣
      </span>
      <div className="absolute z-10 w-0.5 -translate-x-1/2 bg-white/90" style={{ left: `${hookX}%`, top: '12%', height: `${Math.max(0, hookY - 12)}%` }} aria-hidden />
      <span className="absolute z-10 -translate-x-1/2 text-[18px]" style={{ left: `${hookX}%`, top: `${hookY}%` }} aria-hidden>
        🪝
      </span>
      {fish.map((f) => {
        const isWin = winPos && win && f.s.studentId === win.s.studentId;
        const p = isWin ? { x: winPos!.x, right: true } : fx(f, now);
        const y = isWin ? winPos!.y + 3 : f.y;
        return (
          <div key={f.s.studentId} className="absolute z-[5] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center" style={{ left: `${p.x}%`, top: `${y}%` }}>
            <span className={cn('leading-none', fs)} style={{ transform: isWin ? 'rotate(-90deg)' : p.right ? 'scaleX(-1)' : undefined }} aria-hidden>
              {f.emoji}
            </span>
            <span className={cn('whitespace-nowrap rounded-full px-1.5 text-[10.5px] font-semibold', isWin ? 'bg-sun-500 text-navy-950' : 'bg-navy-950/50 text-white')}>
              {f.s.studentNumber ?? ''} {shortName(f.s).split(' ').pop()}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ───────── 4. Gieo xúc xắc số thứ tự ─────────
export function Dice({ pool, run, sound, duration, onDone }: GameProps) {
  const numOf = (s: OralStudent) => s.studentNumber ?? pool.indexOf(s) + 1;
  const digits = String(Math.max(1, ...pool.map(numOf))).length;
  const [faces, setFaces] = useState<number[]>(() => Array.from({ length: digits }, () => 0));
  const [rolling, setRolling] = useState<boolean[]>([]);
  const [tilt, setTilt] = useState<number[]>([]);
  const [shown, setShown] = useState<OralStudent | null>(null);
  const timers = useTimers();

  useEffect(() => {
    if (!run) return;
    timers.clear();
    setShown(null);
    const target = String(numOf(run.winner)).padStart(digits, '0').split('').map(Number);
    setFaces(target.map(() => 0));
    setRolling(target.map(() => true));
    const stopAt = target.map((_, i) => duration * 1000 * (i === target.length - 1 ? 1 : 0.55 + (0.3 * i) / target.length));
    let t = 0;
    let interval = 60;
    while (t < stopAt[stopAt.length - 1]) {
      t += interval;
      interval = Math.min(260, interval * 1.035);
      const at = t;
      timers.add(() => {
        setFaces((f) => f.map((v, i) => (at < stopAt[i] ? Math.floor(Math.random() * 10) : v)));
        setTilt(target.map(() => (Math.random() - 0.5) * 40));
        sfx.tick(sound);
      }, at);
    }
    stopAt.forEach((ms, i) =>
      timers.add(() => {
        setFaces((f) => f.map((v, k) => (k === i ? target[i] : v)));
        setRolling((r) => r.map((v, k) => (k === i ? false : v)));
        sfx.beep(sound, 880);
      }, ms + 10),
    );
    const end = stopAt[stopAt.length - 1];
    timers.add(() => setShown(run.winner), end + 300);
    timers.add(() => onDone(run.winner), end + 1500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.nonce]);

  return (
    <div className="py-4 text-center">
      <div className="flex justify-center gap-5">
        {faces.map((d, i) => (
          <div
            key={i}
            className={cn(
              'grid size-32 place-items-center rounded-[28px] border-4 bg-white font-serif text-[84px] font-black text-navy-900 shadow-[0_10px_0_#9aa7bd] transition-transform duration-75 sm:size-40 sm:text-[104px]',
              rolling[i] ? 'border-coral-600' : 'border-sun-500',
            )}
            style={{ transform: rolling[i] ? `rotate(${tilt[i] ?? 0}deg) scale(0.95)` : undefined }}
          >
            {d}
          </div>
        ))}
      </div>
      <p className="mt-6 text-[15px] text-white/70">{digits > 1 ? 'Xúc xắc trái là hàng chục, phải là hàng đơn vị' : 'Số trên xúc xắc là số thứ tự'}</p>
      <p className={cn('mt-2 min-h-[44px] font-serif text-[30px] font-bold text-sun-500 transition-opacity', shown ? 'opacity-100' : 'opacity-0')}>
        {shown ? `Số ${numOf(shown)} — ${shown.fullName}` : '…'}
      </p>
      {pool.length < 2 && <p className="text-[13px] text-white/60">Chỉ còn một bạn trong lượt.</p>}
    </div>
  );
}

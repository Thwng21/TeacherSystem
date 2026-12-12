'use client';

/**
 * Các trò chơi chọn ngẫu nhiên học sinh lên trả bài.
 * Người được chọn luôn quyết định TRƯỚC bằng Math.random (công bằng), hiệu ứng chỉ để tạo không khí.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import type { OralStudent } from './api';

export type GameKey =
  | 'wheel'
  | 'duck'
  | 'balloons'
  | 'fishing'
  | 'dice'
  | 'lights'
  | 'slot'
  | 'cards'
  | 'rockets'
  | 'darts'
  | 'gacha'
  | 'frog'
  | 'eggs'
  | 'bomb'
  | 'claw'
  | 'moles'
  | 'spotlight'
  | 'train';

export const GAMES: { key: GameKey; name: string; emoji: string; hint: string; action: string }[] = [
  { key: 'wheel', name: 'Vòng quay may mắn', emoji: '🎡', hint: 'Quay bánh xe tên cả lớp', action: 'Quay!' },
  { key: 'duck', name: 'Đua vịt', emoji: '🦆', hint: 'Cả lớp đua, vịt về nhất lên bảng', action: 'Xuất phát!' },
  { key: 'balloons', name: 'Nổ bóng bay', emoji: '🎈', hint: 'Bóng nổ dần, còn lại bạn nào?', action: 'Bắn bóng!' },
  { key: 'fishing', name: 'Câu cá', emoji: '🎣', hint: 'Thả câu, cá nào cắn câu?', action: 'Thả câu!' },
  { key: 'dice', name: 'Gieo xúc xắc', emoji: '🎲', hint: 'Xúc xắc ra số thứ tự', action: 'Gieo!' },
  { key: 'rockets', name: 'Phóng tên lửa', emoji: '🚀', hint: 'Tên lửa nào lên mặt trăng trước?', action: 'Phóng!' },
  { key: 'bomb', name: 'Chuyền bom', emoji: '💣', hint: 'Bom chuyền vòng quanh lớp, nổ ở tay ai?', action: 'Châm ngòi!' },
  { key: 'claw', name: 'Máy gắp thú', emoji: '🧸', hint: 'Càng gắp chọn trúng thú bông của bạn nào?', action: 'Gắp!' },
  { key: 'eggs', name: 'Trứng nở', emoji: '🥚', hint: 'Trứng rung, nứt dần — quả nào nở ra gà con?', action: 'Ấp trứng!' },
  { key: 'frog', name: 'Ếch nhảy lá sen', emoji: '🐸', hint: 'Ếch nhảy khắp ao rồi dừng trên một lá sen', action: 'Nhảy!' },
  { key: 'moles', name: 'Đập chuột chũi', emoji: '🔨', hint: 'Chuột thò lên khắp nơi, con cuối bị đập búa', action: 'Bắt đầu!' },
  { key: 'darts', name: 'Ném phi tiêu', emoji: '🎯', hint: 'Bảng phi tiêu quay, phi tiêu cắm vào ai?', action: 'Ném!' },
  { key: 'gacha', name: 'Máy gacha', emoji: '🍬', hint: 'Quay núm, viên trứng nhựa rơi ra mang tên ai?', action: 'Quay núm!' },
  { key: 'spotlight', name: 'Đèn pin trong đêm', emoji: '🔦', hint: 'Lớp tắt đèn, đèn pin dừng ở bạn nào?', action: 'Soi đèn!' },
  { key: 'train', name: 'Tàu về ga', emoji: '🚂', hint: 'Toa tàu nào dừng đúng nhà ga?', action: 'Cho tàu chạy!' },
  { key: 'lights', name: 'Đèn nhảy', emoji: '💡', hint: 'Đèn chạy khắp lớp rồi dừng lại', action: 'Bắt đầu!' },
  { key: 'slot', name: 'Máy quay số', emoji: '🎰', hint: 'Cuộn tên như máy quay xổ số', action: 'Quay số!' },
  { key: 'cards', name: 'Lật thẻ bí mật', emoji: '🃏', hint: 'Mời một bạn chọn thẻ để lật', action: '' },
];

export const SEG_COLORS = ['#e8594a', '#f2b632', '#3a9ad9', '#3bab6f', '#8a63d2', '#f08a3c', '#1f9e9a', '#d9487e'];

export const shortName = (s: OralStudent) => {
  const w = s.fullName.trim().split(/\s+/);
  return w.slice(-2).join(' ') || s.studentCode;
};
export const label = (s: OralStudent) => `${s.studentNumber ?? ''}${s.studentNumber ? '. ' : ''}${shortName(s)}`;

// ───────── Âm thanh (WebAudio, không cần file) ─────────
let ctx: AudioContext | null = null;
export function tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.05, delay = 0) {
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur);
  } catch {
    /* trình duyệt chặn âm thanh — bỏ qua */
  }
}
export const sfx = {
  tick: (on: boolean) => on && tone(1100, 0.035, 'square', 0.03),
  win: (on: boolean) => {
    if (!on) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, i * 0.11));
  },
  flip: (on: boolean) => on && tone(420, 0.12, 'sine', 0.08),
  beep: (on: boolean, freq = 660) => on && tone(freq, 0.18, 'sine', 0.09),
  pop: (on: boolean) => {
    if (!on) return;
    tone(180 + Math.random() * 120, 0.09, 'sawtooth', 0.07);
    tone(900, 0.03, 'square', 0.03);
  },
  quack: (on: boolean) => {
    if (!on) return;
    tone(520, 0.07, 'sawtooth', 0.04);
    tone(430, 0.09, 'sawtooth', 0.04, 0.07);
  },
  splash: (on: boolean) => on && [300, 220, 160].forEach((f, i) => tone(f, 0.12, 'triangle', 0.06, i * 0.06)),
};

export const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);

export function useAnim() {
  const raf = useRef<number | null>(null);
  useEffect(() => () => void (raf.current && cancelAnimationFrame(raf.current)), []);
  return (duration: number, frame: (p: number) => void, done: () => void) => {
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      frame(easeOut(t));
      if (t < 1) raf.current = requestAnimationFrame(step);
      else done();
    };
    raf.current = requestAnimationFrame(step);
  };
}

export interface GameProps {
  pool: OralStudent[];
  /** Chỉ số người thắng được chọn trước; null = chưa quay */
  run: { winner: OralStudent; nonce: number } | null;
  sound: boolean;
  /** Thời gian hiệu ứng (giây), giáo viên chọn */
  duration: number;
  onDone: (s: OralStudent) => void;
  onPick?: () => void;
}

// ───────── 1. Vòng quay ─────────
export function Wheel({ pool, run, sound, duration, onDone }: GameProps) {
  const [rot, setRot] = useState(0);
  const rotRef = useRef(0);
  const anim = useAnim();
  const n = pool.length;
  const seg = 360 / Math.max(1, n);

  useEffect(() => {
    if (!run) return;
    const w = pool.findIndex((s) => s.studentId === run.winner.studentId);
    if (w < 0) return;
    const from = rotRef.current;
    const jitter = (Math.random() - 0.5) * seg * 0.6;
    const target = -((w + 0.5) * seg) + jitter;
    const delta = (((target - from) % 360) + 360) % 360;
    const to = from + 360 * (Math.max(2, Math.round(duration * 1.1)) + Math.floor(Math.random() * 2)) + delta;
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
      () => onDone(run.winner),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.nonce]);

  const R = 200;
  const pt = (deg: number, r: number) => [R + r * Math.sin((deg * Math.PI) / 180), R - r * Math.cos((deg * Math.PI) / 180)];
  const fs = n <= 8 ? 17 : n <= 16 ? 14 : n <= 28 ? 11 : 9;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[min(78vh,560px)]">
      <div className="absolute left-1/2 top-[-6px] z-10 -translate-x-1/2 drop-shadow-md">
        <svg width="40" height="46" viewBox="0 0 40 46" aria-hidden>
          <path d="M20 46 L4 10 A18 18 0 1 1 36 10 Z" fill="#12213a" />
          <circle cx="20" cy="17" r="6" fill="#f2b632" />
        </svg>
      </div>
      <svg viewBox="0 0 400 400" className="size-full drop-shadow-xl" role="img" aria-label="Vòng quay tên học sinh">
        <circle cx={R} cy={R} r={R} fill="#12213a" />
        <g style={{ transform: `rotate(${rot}deg)`, transformOrigin: '200px 200px' }}>
          {n === 1 ? (
            <circle cx={R} cy={R} r={R - 8} fill={SEG_COLORS[0]} />
          ) : (
            pool.map((s, i) => {
              const [x1, y1] = pt(i * seg, R - 8);
              const [x2, y2] = pt((i + 1) * seg, R - 8);
              return <path key={s.studentId} d={`M${R} ${R} L${x1} ${y1} A${R - 8} ${R - 8} 0 ${seg > 180 ? 1 : 0} 1 ${x2} ${y2} Z`} fill={SEG_COLORS[i % SEG_COLORS.length]} stroke="#fff" strokeWidth={n > 30 ? 0.6 : 1.5} />;
            })
          )}
          {pool.map((s, i) => (
            <g key={s.studentId} transform={`translate(${R} ${R}) rotate(${(i + 0.5) * seg - 90})`}>
              <text x={R - 20} y={0} dominantBaseline="middle" textAnchor="end" fontSize={fs} fontWeight={700} fill="#fff" style={{ paintOrder: 'stroke', stroke: 'rgb(0 0 0 / 0.25)', strokeWidth: 2 }}>
                {(n > 28 ? String(s.studentNumber ?? i + 1) + ' ' + shortName(s).split(' ').pop() : label(s)).slice(0, 18)}
              </text>
            </g>
          ))}
        </g>
        {Array.from({ length: 24 }, (_, i) => {
          const [x, y] = pt(i * 15, R - 4);
          return <circle key={i} cx={x} cy={y} r={2.6} fill={i % 2 ? '#f2b632' : '#fff'} />;
        })}
        <circle cx={R} cy={R} r={34} fill="#fff" stroke="#12213a" strokeWidth={6} />
        <text x={R} y={R} textAnchor="middle" dominantBaseline="middle" fontSize={24}>
          ⭐
        </text>
      </svg>
    </div>
  );
}

// ───────── 2. Đèn nhảy ─────────
export function Lights({ pool, run, sound, duration, onDone }: GameProps) {
  const [lit, setLit] = useState<string | null>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    if (!run) return;
    timers.current.forEach(clearTimeout);
    // Số bước theo thời gian giáo viên chọn; nhịp chậm dần, tổng đúng bằng `duration`
    const steps = Math.max(10, Math.min(140, Math.round(duration * 5.5)));
    const raw = Array.from({ length: steps }, (_, i) => 55 + Math.pow(i / steps, 3) * 520);
    const k = (duration * 1000) / raw.reduce((a, b) => a + b, 0);
    let t = 0;
    let prev = '';
    for (let i = 0; i < steps; i++) {
      const last = i === steps - 1;
      let id = run.winner.studentId;
      if (!last) {
        do id = pool[Math.floor(Math.random() * pool.length)].studentId;
        while (pool.length > 1 && id === prev);
      }
      prev = id;
      t += raw[i] * k;
      timers.current.push(
        window.setTimeout(() => {
          setLit(id);
          sfx.tick(sound);
          if (last) window.setTimeout(() => onDone(run.winner), 450);
        }, t),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.nonce]);

  const cols = pool.length > 36 ? 'grid-cols-4 sm:grid-cols-6 lg:grid-cols-8' : 'grid-cols-3 sm:grid-cols-5 lg:grid-cols-6';
  return (
    <div className={cn('grid gap-2', cols)}>
      {pool.map((s, i) => (
        <div
          key={s.studentId}
          className={cn(
            'min-w-0 rounded-xl border-2 px-2 py-3 text-center transition-all duration-100',
            lit === s.studentId ? 'scale-105 border-sun-500 bg-sun-500 text-navy-950 shadow-[0_0_24px_6px_rgb(242_182_50/0.7)]' : 'border-white/10 bg-white/5 text-white/80',
          )}
        >
          <div className="text-[11px] opacity-70">{s.studentNumber ?? i + 1}</div>
          <div className="truncate text-[14px] font-semibold sm:text-[15px]">{shortName(s)}</div>
        </div>
      ))}
    </div>
  );
}

// ───────── 3. Máy quay số ─────────
const ROW = 76;
export function Slot({ pool, run, sound, duration, onDone }: GameProps) {
  const anim = useAnim();
  const [strip, setStrip] = useState<OralStudent[]>(() => pool.slice(0, 3));
  const [y, setY] = useState(0);

  useEffect(() => {
    if (!run) return;
    const shuffled = () => [...pool].sort(() => Math.random() - 0.5);
    let s: OralStudent[] = [];
    const len = Math.max(12, Math.round(duration * 8));
    while (s.length < len) s = s.concat(shuffled());
    const current = strip[1] ?? pool[0];
    s = [strip[0] ?? current, current, ...s.slice(0, len), run.winner, ...shuffled().slice(0, 2)];
    setStrip(s);
    const target = (s.length - 4) * ROW; // người thắng ở hàng giữa
    let last = 0;
    setY(0);
    anim(
      duration * 1000,
      (p) => {
        const v = target * p;
        setY(v);
        const cur = Math.floor(v / ROW);
        if (cur !== last) {
          last = cur;
          sfx.tick(sound);
        }
      },
      () => {
        // Thu gọn dải để lần quay sau bắt đầu từ người vừa trúng
        const keep = s.slice(-4, -1);
        setStrip(keep);
        setY(0);
        onDone(run.winner);
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.nonce]);

  return (
    <div className="mx-auto w-full max-w-xl">
      <div className="rounded-[28px] border-4 border-sun-500 bg-gradient-to-b from-coral-600 to-[#b83d31] p-4 shadow-2xl sm:p-6">
        <div className="mb-3 flex justify-center gap-2" aria-hidden>
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className={cn('size-2.5 rounded-full', i % 2 ? 'bg-sun-500' : 'bg-white')} />
          ))}
        </div>
        <div className="relative overflow-hidden rounded-2xl border-4 border-navy-950 bg-white" style={{ height: ROW * 3 }}>
          <div style={{ transform: `translateY(${-y}px)` }}>
            {strip.map((s, i) => (
              <div key={i} className="flex items-center justify-center gap-3 px-4 text-navy-950" style={{ height: ROW }}>
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-navy-900 text-[15px] font-bold text-sun-500">{s.studentNumber ?? '•'}</span>
                <span className="min-w-0 truncate text-[26px] font-bold sm:text-[32px]">{s.fullName}</span>
              </div>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[76px] bg-gradient-to-b from-white via-white/70 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[76px] bg-gradient-to-t from-white via-white/70 to-transparent" />
          <div className="pointer-events-none absolute inset-x-2 border-y-4 border-sun-500" style={{ top: ROW, height: ROW }} />
        </div>
      </div>
    </div>
  );
}

// ───────── 4. Lật thẻ ─────────
export function Cards({ pool, sound, onDone, deal }: Omit<GameProps, 'run' | 'duration'> & { deal: number }) {
  const count = Math.min(pool.length, 12);
  // `deal` cố ý nằm trong deps: bấm "Chia lại" thì xáo thẻ mới
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hands = useMemo(() => [...pool].sort(() => Math.random() - 0.5).slice(0, count), [pool, count, deal]);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    setOpen(new Set());
    setPicked(null);
  }, [hands]);

  const flip = (i: number) => {
    if (picked !== null) return;
    sfx.flip(sound);
    setPicked(i);
    setOpen(new Set([i]));
    window.setTimeout(() => onDone(hands[i]), 900);
  };

  return (
    <div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {hands.map((s, i) => (
          <button
            key={`${deal}-${s.studentId}`}
            type="button"
            onClick={() => flip(i)}
            disabled={picked !== null && !open.has(i)}
            aria-label={open.has(i) ? s.fullName : `Thẻ số ${i + 1}`}
            className="group aspect-[3/4] [perspective:800px]"
          >
            <div className={cn('relative size-full transition-transform duration-700 preserve-3d', open.has(i) && '[transform:rotateY(180deg)]')}>
              <div
                className={cn(
                  'absolute inset-0 grid place-items-center rounded-2xl border-4 border-white/80 backface-hidden shadow-lg transition-transform group-hover:-translate-y-1 group-enabled:cursor-pointer',
                  ['bg-coral-600', 'bg-sky-600', 'bg-leaf-600', 'bg-grape-600', 'bg-sun-500', 'bg-teal-600'][i % 6],
                )}
              >
                <span className="text-[34px] font-black text-white drop-shadow sm:text-[44px]">{i + 1}</span>
                <span className="absolute bottom-2 text-[18px]" aria-hidden>
                  ❓
                </span>
              </div>
              <div className="absolute inset-0 grid place-items-center rounded-2xl border-4 border-sun-500 bg-white p-2 text-center text-navy-950 backface-hidden [transform:rotateY(180deg)]">
                <div className="min-w-0">
                  <div className="text-[12px] text-muted">STT {s.studentNumber ?? '—'}</div>
                  <div className="break-words text-[17px] font-bold leading-tight">{s.fullName}</div>
                </div>
              </div>
            </div>
          </button>
        ))}
      </div>
      {pool.length > count && <p className="mt-3 text-center text-[13px] text-white/60">Chia ngẫu nhiên {count} thẻ từ {pool.length} học sinh — bấm “Chia lại” để đổi thẻ.</p>}
    </div>
  );
}

// ───────── Pháo giấy ─────────
export function Confetti({ burst }: { burst: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 90 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        dur: 1.8 + Math.random() * 1.6,
        color: SEG_COLORS[i % SEG_COLORS.length],
        size: 6 + Math.random() * 8,
        rot: Math.random() * 360,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [burst],
  );
  if (!burst) return null;
  return (
    <div key={burst} className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" aria-hidden>
      <style>{`@keyframes confetti-fall{0%{transform:translateY(-10vh) rotate(0)}100%{transform:translateY(110vh) rotate(720deg)}}`}</style>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="absolute top-0 block"
          style={{ left: `${p.left}%`, width: p.size, height: p.size * 0.45, background: p.color, transform: `rotate(${p.rot}deg)`, animation: `confetti-fall ${p.dur}s ${p.delay}s ease-in forwards` }}
        />
      ))}
    </div>
  );
}

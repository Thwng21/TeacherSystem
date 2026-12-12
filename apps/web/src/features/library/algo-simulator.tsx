'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Copy, Download, Dices, Maximize2, Minimize2, Pause, Play, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { runAlgoSim, type AlgoSim, type SimInput, type SimStep, type SimValue } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { saveBlob } from '@/lib/api-client';
import { cn } from '@/lib/cn';

const SPEEDS = [
  { label: 'Chậm', ms: 1600 },
  { label: 'Vừa', ms: 850 },
  { label: 'Nhanh', ms: 350 },
];

const KEYWORDS = new Set(['def', 'for', 'in', 'range', 'if', 'elif', 'else', 'while', 'return', 'and', 'or', 'not', 'True', 'False', 'None', 'import']);
const BUILTINS = new Set(['print', 'input', 'int', 'float', 'len', 'str', 'round', 'max', 'min', 'sum']);

/** Tô màu cú pháp Python đơn giản: chuỗi, chú thích, số, từ khoá, hàm có sẵn. */
function PyLine({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  const re = /(#.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const [tok] = m;
    const cls = m[1] ? 'text-ivory-50/45 italic' : m[2] ? 'text-[#f6c177]' : m[3] ? 'text-[#9ccfd8]' : KEYWORDS.has(tok) ? 'text-[#eb6f92] font-semibold' : BUILTINS.has(tok) ? 'text-[#7fd1ae]' : '';
    parts.push(
      cls ? (
        <span key={k++} className={cls}>
          {tok}
        </span>
      ) : (
        tok
      ),
    );
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts.length ? parts : ' '}</>;
}

function showValue(v: SimValue): string {
  if (Array.isArray(v)) return `[${v.join(', ')}]`;
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (v === null) return 'None';
  return String(v);
}

function parseArr(s: string) {
  return s
    .split(/[\s,;]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map(Number)
    .filter((x) => Number.isFinite(x));
}

function CellBar({ value, max, state, label, index, pointers, faded, big = false }: { big?: boolean; value: number | string; max: number; state: 'idle' | 'compare' | 'swap' | 'done' | 'found'; label?: string; index: number; pointers: string[]; faded: boolean }) {
  const isNum = typeof value === 'number';
  // Chiều cao theo % vùng cột → không bao giờ tràn khung, ở cả cỡ thường lẫn khi phóng to
  const pct = isNum ? Math.max(6, (Math.abs(value) / (max || 1)) * 100) : 35;
  const color = {
    idle: 'bg-sky-600/80 border-sky-600',
    compare: 'bg-sun-500 border-amber-600',
    swap: 'bg-coral-600 border-coral-600',
    done: 'bg-leaf-600 border-leaf-600',
    found: 'bg-leaf-600 border-navy-900 ring-4 ring-sun-500',
  }[state];
  return (
    <div className={cn('flex h-full min-w-0 flex-1 flex-col items-center transition-opacity', faded && 'opacity-25')} style={{ maxWidth: big ? 120 : 64 }}>
      <div className={cn('relative w-full min-h-0 flex-1', big ? 'mt-9' : 'mt-6')}>
        <div className={cn('absolute inset-x-0 bottom-0 rounded-t-sm border transition-all duration-300', color, state === 'compare' && 'animate-pulse')} style={{ height: `${pct}%` }}>
          <span className={cn('absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap font-semibold tabular-nums', big ? 'text-[22px]' : 'text-[13px]', state === 'compare' ? 'text-amber-600' : state === 'swap' ? 'text-coral-600' : 'text-ink')}>{label ?? String(value)}</span>
        </div>
      </div>
      <span className="mt-1 text-[11px] text-subtle tabular-nums">{index}</span>
      <span className="flex min-h-[18px] flex-wrap justify-center gap-0.5">
        {pointers.map((p) => (
          <span key={p} className="rounded-xs bg-navy-900 px-1 text-[10.5px] font-semibold leading-4 text-ivory-50">
            {p}
          </span>
        ))}
      </span>
    </div>
  );
}

function ArrayView({ step, big = false }: { step: SimStep; big?: boolean }) {
  const arr = step.arr ?? [];
  const mk = step.marks ?? {};
  const max = Math.max(1, ...arr.map((v) => (typeof v === 'number' ? Math.abs(v) : 1)));
  const ptrAt = (i: number) =>
    Object.entries(mk.pointers ?? {})
      .filter(([, v]) => v === i)
      .map(([k]) => k);
  return (
    <div className={cn('flex items-stretch gap-1.5 overflow-x-auto rounded-sm border border-ivory-300 bg-ivory-50 px-3 pb-2 pt-3 sm:gap-2', big ? 'h-[46vh] min-h-[300px]' : 'h-[230px]')} aria-label={`Mảng: ${arr.join(', ')}`}>
      {arr.map((v, i) => {
        const state = mk.found === i ? 'found' : mk.swap?.includes(i) ? 'swap' : mk.compare?.includes(i) ? 'compare' : mk.done?.includes(i) ? 'done' : 'idle';
        const faded = !!mk.range && (i < mk.range[0] || i > mk.range[1]);
        return <CellBar key={i} big={big} value={v} max={max} state={state} index={i} pointers={ptrAt(i)} faded={faded} label={typeof v === 'string' ? `"${v}"` : undefined} />;
      })}
    </div>
  );
}

const LEGEND = [
  ['bg-sun-500', 'Đang so sánh'],
  ['bg-coral-600', 'Vừa đổi chỗ / ghi'],
  ['bg-leaf-600', 'Đúng vị trí / tìm thấy'],
  ['bg-sky-600/80', 'Chưa xét'],
] as const;

/** Bộ mô phỏng: code Python + chạy từng bước + mảng + biến + màn hình kết quả. */
export function AlgoSimulator({ sim, compact = false, initialStep = 0 }: { sim: AlgoSim; compact?: boolean; initialStep?: number }) {
  const [input, setInput] = useState<SimInput>(sim.defaults);
  const [draft, setDraft] = useState({
    arr: (sim.defaults.arr ?? []).join(', '),
    target: String(sim.defaults.target ?? ''),
    n: String(sim.defaults.n ?? ''),
    a: String(sim.defaults.a ?? ''),
    b: String(sim.defaults.b ?? ''),
    text: sim.defaults.text ?? '',
    char: sim.defaults.char ?? '',
  });
  const run = useMemo(() => runAlgoSim(sim, input), [sim, input]);
  const [at, setAt] = useState(initialStep);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const steps = run.steps;
  const step = steps[Math.min(at, steps.length - 1)];
  const prev = at > 0 ? steps[at - 1] : null;
  const lines = run.code.split('\n');

  // Phóng to: dùng chế độ toàn màn hình của trình duyệt (chiếu lên máy chiếu); nếu không được thì phủ kín cửa sổ.
  const boxRef = useRef<HTMLElement>(null);
  const [big, setBig] = useState(false);
  useEffect(() => {
    const sync = () => {
      if (!document.fullscreenElement && boxRef.current?.dataset.fs === '1') {
        boxRef.current.dataset.fs = '';
        setBig(false);
      }
    };
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  useEffect(() => {
    if (!big) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [big]);
  const toggleBig = async () => {
    const el = boxRef.current;
    if (big) {
      setBig(false);
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      return;
    }
    setBig(true);
    if (el?.requestFullscreen) {
      try {
        await el.requestFullscreen();
        el.dataset.fs = '1';
      } catch {
        // trình duyệt không cho toàn màn hình → vẫn phủ kín cửa sổ
      }
    }
  };

  useEffect(() => {
    if (!playing) return;
    if (at >= steps.length - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setAt((x) => x + 1), SPEEDS[speed].ms);
    return () => clearTimeout(t);
  }, [playing, at, steps.length, speed]);

  const apply = (next: SimInput) => {
    setInput(next);
    setAt(0);
    setPlaying(false);
  };
  const applyDraft = () => {
    const arr = parseArr(draft.arr);
    if (sim.inputs.includes('arr') && !arr.length) return toast.error('Nhập dãy số, cách nhau bởi dấu phẩy');
    const next = runAlgoSim(sim, { arr, target: Number(draft.target), n: Number(draft.n), a: Number(draft.a), b: Number(draft.b), text: draft.text, char: draft.char }).input;
    setDraft({ ...draft, arr: (next.arr ?? []).join(', '), target: String(next.target ?? ''), n: String(next.n ?? ''), a: String(next.a ?? ''), b: String(next.b ?? ''), text: next.text ?? '', char: next.char ?? '' });
    apply(next);
  };
  const randomize = () => {
    const len = 5 + Math.floor(Math.random() * 4);
    const arr = Array.from({ length: len }, () => 1 + Math.floor(Math.random() * 60));
    const target = Math.random() < 0.75 ? arr[Math.floor(Math.random() * len)] : 61 + Math.floor(Math.random() * 30);
    const next = runAlgoSim(sim, { ...input, arr, target }).input;
    setDraft({ ...draft, arr: (next.arr ?? []).join(', '), target: String(next.target ?? '') });
    apply(next);
  };

  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input, textarea, select')) return;
    if (e.key === 'ArrowRight') setAt((x) => Math.min(steps.length - 1, x + 1));
    else if (e.key === 'ArrowLeft') setAt((x) => Math.max(0, x - 1));
    else if (e.key === ' ') setPlaying((p) => !p);
    else if (e.key === 'Escape' && big && !document.fullscreenElement) setBig(false);
    else if (e.key === 'f' || e.key === 'F') void toggleBig();
    else return;
    e.preventDefault();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(run.code);
      toast.success('Đã sao chép code Python');
    } catch {
      toast.error('Trình duyệt không cho sao chép — hãy bôi đen và Ctrl+C');
    }
  };

  const field = 'h-9 rounded-xs border border-ivory-300 bg-white px-2.5 text-sm focus:border-navy-700 focus:outline-none';

  return (
    <section
      ref={boxRef}
      onKeyDown={onKey}
      className={cn('min-w-0 rounded-sm border border-ivory-300 bg-white', big && 'fixed inset-0 z-[60] overflow-y-auto rounded-none border-0')}
      aria-label={`Mô phỏng ${sim.title}`}
      aria-modal={big || undefined}
      role={big ? 'dialog' : undefined}
    >
      {(!compact || big) && (
        <header className="border-b border-ivory-200 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={cn('min-w-0 font-serif font-semibold text-navy-900', big ? 'text-[26px]' : 'text-[18px]')}>{sim.title}</h3>
            {sim.complexity && <Badge tone="navy">{sim.complexity}</Badge>}
            {big && (
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => void toggleBig()} aria-label="Thu nhỏ mô phỏng">
                <Minimize2 aria-hidden className="size-4" /> Thu nhỏ (Esc)
              </Button>
            )}
          </div>
          <p className={cn('mt-1 text-muted', big ? 'text-[16px]' : 'text-[13.5px]')}>{sim.idea}</p>
        </header>
      )}

      {/* Dữ liệu vào */}
      <form
        className="flex flex-wrap items-end gap-2 border-b border-ivory-200 bg-ivory-50/70 px-4 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          applyDraft();
        }}
      >
        {sim.inputs.includes('arr') && (
          <label className="min-w-0 flex-1 basis-56 text-[12.5px] font-medium">
            Dãy số {sim.id === 'binary-search' && <span className="font-normal text-subtle">(tự sắp xếp tăng dần)</span>}
            <input className={cn(field, 'mt-1 block w-full')} value={draft.arr} onChange={(e) => setDraft({ ...draft, arr: e.target.value })} placeholder="5, 3, 8, 1, 4" />
          </label>
        )}
        {sim.inputs.includes('target') && (
          <label className="w-24 text-[12.5px] font-medium">
            Cần tìm x
            <input type="number" className={cn(field, 'mt-1 block w-full')} value={draft.target} onChange={(e) => setDraft({ ...draft, target: e.target.value })} />
          </label>
        )}
        {sim.inputs.includes('n') && (
          <label className="w-28 text-[12.5px] font-medium">
            n
            <input type="number" className={cn(field, 'mt-1 block w-full')} value={draft.n} onChange={(e) => setDraft({ ...draft, n: e.target.value })} />
          </label>
        )}
        {sim.inputs.includes('ab') && (
          <>
            <label className="w-24 text-[12.5px] font-medium">
              a
              <input type="number" className={cn(field, 'mt-1 block w-full')} value={draft.a} onChange={(e) => setDraft({ ...draft, a: e.target.value })} />
            </label>
            <label className="w-24 text-[12.5px] font-medium">
              b
              <input type="number" className={cn(field, 'mt-1 block w-full')} value={draft.b} onChange={(e) => setDraft({ ...draft, b: e.target.value })} />
            </label>
          </>
        )}
        {sim.inputs.includes('text') && (
          <label className="min-w-0 flex-1 basis-40 text-[12.5px] font-medium">
            Xâu
            <input className={cn(field, 'mt-1 block w-full')} maxLength={24} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
          </label>
        )}
        {sim.inputs.includes('char') && (
          <label className="w-20 text-[12.5px] font-medium">
            Kí tự
            <input className={cn(field, 'mt-1 block w-full')} maxLength={2} value={draft.char} onChange={(e) => setDraft({ ...draft, char: e.target.value })} />
          </label>
        )}
        <Button type="submit" size="sm" variant="secondary">
          <RotateCcw aria-hidden className="size-4" /> Chạy lại với dữ liệu này
        </Button>
        {sim.inputs.includes('arr') && (
          <Button type="button" size="sm" variant="ghost" onClick={randomize}>
            <Dices aria-hidden className="size-4" /> Ngẫu nhiên
          </Button>
        )}
      </form>

      {/* Điều khiển */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ivory-200 px-4 py-2.5">
        <div className="flex items-center gap-1" role="group" aria-label="Điều khiển chạy">
          <Button size="sm" variant="ghost" aria-label="Về bước đầu" onClick={() => (setAt(0), setPlaying(false))} disabled={at === 0}>
            <ChevronFirst aria-hidden className="size-4" />
          </Button>
          <Button size="sm" variant="ghost" aria-label="Lùi một bước" onClick={() => setAt(Math.max(0, at - 1))} disabled={at === 0}>
            <ChevronLeft aria-hidden className="size-4" />
          </Button>
          <Button size="sm" onClick={() => (at >= steps.length - 1 ? (setAt(0), setPlaying(true)) : setPlaying(!playing))} className="min-w-[104px]">
            {playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />} {playing ? 'Tạm dừng' : at >= steps.length - 1 ? 'Chạy lại' : at === 0 ? 'Chạy' : 'Tiếp tục'}
          </Button>
          <Button size="sm" variant="ghost" aria-label="Tiến một bước" onClick={() => setAt(Math.min(steps.length - 1, at + 1))} disabled={at >= steps.length - 1}>
            <ChevronRight aria-hidden className="size-4" />
          </Button>
          <Button size="sm" variant="ghost" aria-label="Tới bước cuối" onClick={() => (setAt(steps.length - 1), setPlaying(false))} disabled={at >= steps.length - 1}>
            <ChevronLast aria-hidden className="size-4" />
          </Button>
        </div>
        <span className="inline-flex rounded-xs border border-ivory-300" role="group" aria-label="Tốc độ">
          {SPEEDS.map((s, i) => (
            <button key={s.label} type="button" aria-pressed={speed === i} onClick={() => setSpeed(i)} className={cn('px-2.5 py-1 text-[12.5px] first:rounded-l-xs last:rounded-r-xs', speed === i ? 'bg-navy-700 text-white' : 'hover:bg-ivory-100')}>
              {s.label}
            </button>
          ))}
        </span>
        <label className="flex min-w-[160px] flex-1 items-center gap-2 text-[12.5px] text-muted">
          <span className="shrink-0 tabular-nums">
            Bước <b className="text-ink">{at + 1}</b>/{steps.length}
          </span>
          <input type="range" min={0} max={steps.length - 1} value={at} onChange={(e) => (setAt(Number(e.target.value)), setPlaying(false))} className="min-w-0 flex-1 accent-navy-700" aria-label="Chọn bước" />
        </label>
        <Button size="sm" variant={big ? 'primary' : 'secondary'} onClick={() => void toggleBig()} title={big ? 'Thu nhỏ (Esc)' : 'Phóng to toàn màn hình (phím F) — tiện chiếu lên máy chiếu'}>
          {big ? <Minimize2 aria-hidden className="size-4" /> : <Maximize2 aria-hidden className="size-4" />} {big ? 'Thu nhỏ' : 'Phóng to'}
        </Button>
      </div>

      <div className="grid min-w-0 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Code + màn hình */}
        <div className="min-w-0 space-y-3">
          <div className="overflow-hidden rounded-sm bg-[#1f2430] text-ivory-50">
            <div className="flex items-center gap-2 border-b border-white/10 px-3 py-1.5 text-[12px] text-ivory-50/70">
              <span className="font-semibold text-sun-500">Python</span>
              <span className="ml-auto" />
              <button type="button" onClick={copy} className="inline-flex items-center gap-1 rounded-xs px-1.5 py-0.5 hover:bg-white/10">
                <Copy aria-hidden className="size-3.5" /> Sao chép
              </button>
              <button type="button" onClick={() => saveBlob(new Blob([run.code + '\n'], { type: 'text/x-python' }), `${sim.id}.py`)} className="inline-flex items-center gap-1 rounded-xs px-1.5 py-0.5 hover:bg-white/10">
                <Download aria-hidden className="size-3.5" /> Tải .py
              </button>
            </div>
            <pre className={cn("overflow-x-auto py-2 font-mono", big ? "text-[17px] leading-8" : "text-[13px] leading-6")}>
              {lines.map((l, i) => {
                const cur = step.line === i + 1;
                return (
                  <div key={i} className={cn('flex min-w-max pr-4', cur && 'bg-sun-500/20 shadow-[inset_3px_0_0_var(--color-sun-500)]')} aria-current={cur ? 'step' : undefined}>
                    <span className={cn('w-10 shrink-0 select-none pr-3 text-right', cur ? 'font-bold text-sun-500' : 'text-ivory-50/35')}>{cur ? '▶' : i + 1}</span>
                    <code className="whitespace-pre">
                      <PyLine text={l} />
                    </code>
                  </div>
                );
              })}
            </pre>
          </div>
          <div className="rounded-sm bg-black px-3 py-2 font-mono text-[13px] leading-6 text-[#7fd1ae]">
            <p className="text-[11px] uppercase tracking-wider text-white/40">Màn hình kết quả</p>
            {step.out.length ? step.out.map((o, i) => <p key={i} className="whitespace-pre-wrap break-words">{o}</p>) : <p className="text-white/30">(chưa có gì)</p>}
          </div>
        </div>

        {/* Trực quan + giải thích */}
        <div className="min-w-0 space-y-3">
          <p className={cn("rounded-sm border-l-4 border-sun-500 bg-sun-100 px-3 py-2 leading-6 text-ink", big ? "text-[18px] leading-8" : "text-[14px]")} aria-live="polite">
            <b className="text-navy-900">Dòng {step.line}:</b> {step.note}
          </p>
          {sim.view === 'array' && step.arr && (
            <>
              <ArrayView step={step} big={big} />
              <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted">
                {LEGEND.map(([c, t]) => (
                  <li key={t} className="inline-flex items-center gap-1.5">
                    <span className={cn('size-3 rounded-xs', c)} /> {t}
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="overflow-hidden rounded-sm border border-ivory-300">
            <table className="w-full text-left text-[13px]">
              <caption className="sr-only">Giá trị các biến</caption>
              <thead className="bg-ivory-100 text-[12px] text-muted">
                <tr>
                  <th className="px-3 py-1.5 font-semibold">Biến</th>
                  <th className="px-3 py-1.5 font-semibold">Giá trị</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(step.vars).length === 0 && (
                  <tr>
                    <td colSpan={2} className="px-3 py-2 text-subtle">
                      Chưa có biến nào
                    </td>
                  </tr>
                )}
                {Object.entries(step.vars).map(([k, v]) => {
                  const changed = !prev || showValue(prev.vars[k] ?? '__') !== showValue(v);
                  return (
                    <tr key={k} className={cn('border-t border-ivory-200', changed && at > 0 && 'bg-coral-100/70')}>
                      <td className="px-3 py-1.5 font-mono font-semibold text-navy-900">{k}</td>
                      <td className="break-all px-3 py-1.5 font-mono">
                        {showValue(v)}
                        {changed && at > 0 && <span className="ml-2 text-[11px] font-sans font-semibold text-coral-600">mới đổi</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {(step.compares !== undefined && (step.compares > 0 || (step.swaps ?? 0) > 0)) && (
            <div className="flex flex-wrap gap-2 text-[12.5px]">
              <span className="rounded-xs bg-amber-100 px-2 py-1 text-amber-600">
                So sánh: <b className="tabular-nums">{step.compares}</b>
              </span>
              {sim.id.includes('sort') && (
                <span className="rounded-xs bg-coral-100 px-2 py-1 text-coral-600">
                  {sim.id === 'insertion-sort' ? 'Dịch chuyển' : 'Đổi chỗ'}: <b className="tabular-nums">{step.swaps}</b>
                </span>
              )}
            </div>
          )}
          <p className="text-[11.5px] text-subtle">Mẹo: bấm vào khung mô phỏng rồi dùng phím ← → để lùi/tiến, phím cách để chạy/dừng.</p>
        </div>
      </div>
    </section>
  );
}

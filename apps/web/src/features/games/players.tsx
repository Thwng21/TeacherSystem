'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowDown, ArrowUp, Check, Circle, Diamond, Eraser, RotateCcw, Square, Timer, Triangle, X } from 'lucide-react';
import {
  parseFillText,
  scrambleWord,
  shuffle,
  type GameAnswerMap,
  type GameData,
  type GameDataMap,
  type GameTemplate,
} from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { useLiveReport, useReportOnChange } from './live-progress';
import { ReflexQuizPlayer, SpotPlayer, TypeAnswerPlayer } from './reflex-players';
import { SentencePlayer, SortPlayer, WordGuessPlayer } from './word-players';

export interface PlayerProps<T extends GameTemplate> {
  data: GameDataMap[T];
  showFeedback: boolean;
  onFinish: (answers: GameAnswerMap[T]) => void;
}

function Progress({ value, total, label }: { value: number; total: number; label?: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-ivory-200" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={value} aria-label={label ?? 'Tiến độ'}>
        <div className="h-full rounded-full bg-gradient-to-r from-sky-600 to-grape-600 transition-[width] duration-300" style={{ width: `${total ? (value / total) * 100 : 0}%` }} />
      </div>
      <span className="tabular shrink-0 text-[13px] font-medium text-muted">
        {value}/{total}
      </span>
    </div>
  );
}

// ───────────────────────── Trắc nghiệm có đồng hồ (Đố vui nhanh & Đúng/Sai) ─────────────────────────

const OPTION_STYLES = [
  { cls: 'bg-sky-600 hover:bg-sky-600/90', icon: Triangle },
  { cls: 'bg-coral-600 hover:bg-coral-600/90', icon: Diamond },
  { cls: 'bg-leaf-600 hover:bg-leaf-600/90', icon: Circle },
  { cls: 'bg-amber-600 hover:bg-amber-600/90', icon: Square },
  { cls: 'bg-grape-600 hover:bg-grape-600/90', icon: Triangle },
  { cls: 'bg-teal-600 hover:bg-teal-600/90', icon: Diamond },
];

interface ChoiceItem {
  prompt: string;
  options: string[];
  answer: number;
  explain?: string;
}

function ChoiceRunner({
  items,
  seconds,
  showFeedback,
  twoChoice = false,
  onFinish,
  onPick,
}: {
  items: ChoiceItem[];
  seconds: number;
  showFeedback: boolean;
  twoChoice?: boolean;
  onFinish: (answers: (number | null)[]) => void;
  /** Mỗi lần chọn (để báo tiến độ khi chơi trực tiếp) */
  onPick?: (answers: (number | null)[], last: boolean) => void;
}) {
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [picked, setPicked] = useState<number | null | undefined>(undefined); // undefined = chưa trả lời
  const [left, setLeft] = useState(seconds);
  const [streak, setStreak] = useState(0);
  const item = items[i];

  const choose = useCallback(
    (v: number | null) => {
      if (picked !== undefined) return;
      setPicked(v);
      const next = [...answers];
      next[i] = v;
      setAnswers(next);
      onPick?.(Array.from(next, (x) => x ?? null), i + 1 >= items.length);
      setStreak((s) => (v === item.answer ? s + 1 : 0));
      const delay = showFeedback ? (item.explain ? 2600 : 1300) : 350;
      setTimeout(() => {
        if (i + 1 >= items.length) onFinish(next);
        else {
          setI(i + 1);
          setPicked(undefined);
          setLeft(seconds);
        }
      }, delay);
    },
    [picked, answers, i, item, items.length, onFinish, onPick, seconds, showFeedback],
  );

  useEffect(() => {
    if (!seconds || picked !== undefined) return;
    if (left <= 0) {
      choose(null);
      return;
    }
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left, seconds, picked, choose]);

  // Phím tắt 1–6 / A–F
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const n = /^[1-6]$/.test(k) ? Number(k) - 1 : 'abcdef'.indexOf(k);
      if (n >= 0 && n < item.options.length) choose(n);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, choose]);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <Progress value={i + (picked !== undefined ? 1 : 0)} total={items.length} />
        </div>
        {seconds > 0 && (
          <span
            className={cn(
              'tabular inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-semibold',
              left <= 5 ? 'bg-critical-soft text-critical' : 'bg-ivory-100 text-ink',
            )}
            aria-live="polite"
          >
            <Timer aria-hidden className="size-3.5" /> {left}s
          </span>
        )}
        {streak >= 2 && <span className="shrink-0 rounded-full bg-sun-100 px-2.5 py-1 text-[12px] font-bold text-amber-600">🔥 {streak} câu liên tiếp</span>}
      </div>

      <div key={i} className="animate-pop rounded-sm border border-ivory-300 bg-white px-5 py-6 text-center shadow-paper sm:px-8 sm:py-8">
        <p className="eyebrow">Câu {i + 1}</p>
        <p className="mt-2 whitespace-pre-line font-serif text-[20px] font-semibold leading-7 text-navy-900 sm:text-[24px] sm:leading-8">{item.prompt}</p>
      </div>

      <div className={cn('grid gap-3', twoChoice ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2')}>
        {item.options.map((opt, k) => {
          const S = twoChoice ? { cls: k === 0 ? 'bg-leaf-600 hover:bg-leaf-600/90' : 'bg-coral-600 hover:bg-coral-600/90', icon: k === 0 ? Check : X } : OPTION_STYLES[k % OPTION_STYLES.length];
          const reveal = picked !== undefined && showFeedback;
          const isRight = k === item.answer;
          const isPicked = picked === k;
          return (
            <button
              key={k}
              type="button"
              disabled={picked !== undefined}
              onClick={() => choose(k)}
              className={cn(
                'flex min-h-16 items-center gap-3 rounded-sm px-4 py-3 text-left text-[16px] font-semibold text-white shadow-sm transition-all disabled:cursor-default',
                S.cls,
                twoChoice && 'min-h-24 justify-center text-[20px]',
                reveal && !isRight && 'opacity-35',
                reveal && isRight && 'ring-4 ring-sun-500 ring-offset-2',
                reveal && isPicked && !isRight && 'animate-shake opacity-80',
                !reveal && picked !== undefined && !isPicked && 'opacity-50',
              )}
            >
              <S.icon aria-hidden className="size-5 shrink-0 fill-white/25" />
              <span className="min-w-0 flex-1 break-words">{opt}</span>
              {reveal && isRight && <Check aria-label="Đáp án đúng" className="size-6 shrink-0" />}
            </button>
          );
        })}
      </div>

      {picked !== undefined && showFeedback && (
        <div
          role="status"
          className={cn(
            'animate-pop rounded-sm px-4 py-3 text-[14px]',
            picked === item.answer ? 'bg-positive-soft text-positive' : 'bg-critical-soft text-critical',
          )}
        >
          <b>{picked === item.answer ? 'Chính xác!' : picked === null ? 'Hết giờ!' : 'Chưa đúng.'}</b>
          {picked !== item.answer && <> Đáp án: {item.options[item.answer]}.</>}
          {item.explain && <span className="block text-ink/80">{item.explain}</span>}
        </div>
      )}
    </div>
  );
}

export function QuizPlayer({ data, showFeedback, onFinish }: PlayerProps<'QUIZ'>) {
  const report = useLiveReport();
  return <ChoiceRunner items={data.items} seconds={data.secondsPerItem ?? 0} showFeedback={showFeedback} onFinish={onFinish} onPick={report} />;
}

export function TrueFalsePlayer({ data, showFeedback, onFinish }: PlayerProps<'TRUE_FALSE'>) {
  const items = useMemo(() => data.items.map((it) => ({ prompt: it.statement, options: ['Đúng', 'Sai'], answer: it.answer ? 0 : 1, explain: it.explain })), [data]);
  const report = useLiveReport();
  const toBool = (a: (number | null)[]) => a.map((v) => (v === null ? null : v === 0));
  return <ChoiceRunner items={items} twoChoice seconds={data.secondsPerItem ?? 0} showFeedback={showFeedback} onFinish={(a) => onFinish(toBool(a))} onPick={(a, last) => report(toBool(a), last)} />;
}

// ───────────────────────── Ghép đôi ─────────────────────────

const LINK_COLORS = ['bg-sky-600', 'bg-coral-600', 'bg-leaf-600', 'bg-grape-600', 'bg-amber-600', 'bg-teal-600', 'bg-rose-600', 'bg-chalk-700'];

export function MatchingPlayer({ data, onFinish }: PlayerProps<'MATCHING'>) {
  const n = data.pairs.length;
  const [rightOrder] = useState(() => shuffle(data.pairs.map((_, i) => i)));
  const [links, setLinks] = useState<(number | null)[]>(() => Array(n).fill(null));
  const [sel, setSel] = useState<number | null>(0);
  const linkedCount = links.filter((v) => v !== null).length;
  useReportOnChange(links);

  const pickRight = (r: number) => {
    if (sel === null) {
      // Bấm vế phải trước: bỏ liên kết nếu đã nối
      const owner = links.indexOf(r);
      if (owner >= 0) setLinks(links.map((v, i) => (i === owner ? null : v)));
      return;
    }
    const next = links.map((v) => (v === r ? null : v));
    next[sel] = r;
    setLinks(next);
    const free = next.findIndex((v, i) => v === null && i > sel);
    setSel(free >= 0 ? free : next.findIndex((v) => v === null) >= 0 ? next.findIndex((v) => v === null) : null);
  };

  return (
    <div className="space-y-4">
      <Progress value={linkedCount} total={n} label="Số cặp đã nối" />
      <p className="text-[13px] text-muted">Chọn một ô bên trái rồi chọn ô tương ứng bên phải. Bấm lại ô bên trái để nối lại.</p>
      <div className="grid grid-cols-2 gap-3 sm:gap-6">
        <ul className="space-y-2">
          {data.pairs.map((p, i) => {
            const color = links[i] !== null ? LINK_COLORS[i % LINK_COLORS.length] : null;
            return (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => setSel(i)}
                  aria-pressed={sel === i}
                  className={cn(
                    'flex min-h-14 w-full items-center gap-2 rounded-sm border-2 bg-white px-3 py-2 text-left text-[14px] font-medium transition-all',
                    sel === i ? 'border-navy-900 shadow-paper' : 'border-ivory-300 hover:border-navy-300',
                  )}
                >
                  <span aria-hidden className={cn('size-3 shrink-0 rounded-full', color ?? 'border border-ivory-300')} />
                  <span className="min-w-0 break-words">{p.left}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <ul className="space-y-2">
          {rightOrder.map((r) => {
            const owner = links.indexOf(r);
            const color = owner >= 0 ? LINK_COLORS[owner % LINK_COLORS.length] : null;
            return (
              <li key={r}>
                <button
                  type="button"
                  onClick={() => pickRight(r)}
                  className={cn(
                    'flex min-h-14 w-full items-center gap-2 rounded-sm border-2 px-3 py-2 text-left text-[14px] transition-all',
                    owner >= 0 ? 'border-transparent bg-ivory-100' : 'border-dashed border-ivory-300 bg-white hover:border-navy-300',
                  )}
                >
                  <span aria-hidden className={cn('size-3 shrink-0 rounded-full', color ?? 'border border-ivory-300')} />
                  <span className="min-w-0 break-words">{data.pairs[r].right}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => setLinks(Array(n).fill(null))} disabled={!linkedCount}>
          <Eraser aria-hidden className="size-4" /> Nối lại từ đầu
        </Button>
        <Button onClick={() => onFinish(links)} disabled={!linkedCount}>
          {linkedCount < n ? `Nộp bài (${linkedCount}/${n} cặp)` : 'Nộp bài'}
        </Button>
      </div>
    </div>
  );
}

// ───────────────────────── Lật thẻ trí nhớ ─────────────────────────

export function MemoryPlayer({ data, onFinish }: PlayerProps<'MEMORY'>) {
  const n = data.pairs.length;
  const [cards] = useState(() =>
    shuffle(data.pairs.flatMap((p, i) => [{ pair: i, text: p.left, side: 'A' as const }, { pair: i, text: p.right, side: 'B' as const }])),
  );
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [moves, setMoves] = useState(0);
  const [miss, setMiss] = useState(false);
  const finished = useRef(false);
  const memo = useMemo(() => ({ moves, matched: matched.size }), [moves, matched]);
  useReportOnChange(memo, 300);

  useEffect(() => {
    if (matched.size === n && !finished.current) {
      finished.current = true;
      const t = setTimeout(() => onFinish({ moves, matched: n }), 700);
      return () => clearTimeout(t);
    }
  }, [matched, n, moves, onFinish]);

  const flip = (k: number) => {
    if (open.length === 2 || open.includes(k) || matched.has(cards[k].pair)) return;
    const next = [...open, k];
    setOpen(next);
    if (next.length === 2) {
      setMoves((m) => m + 1);
      const [a, b] = next.map((x) => cards[x]);
      if (a.pair === b.pair) {
        setTimeout(() => {
          setMatched((s) => new Set(s).add(a.pair));
          setOpen([]);
        }, 350);
      } else {
        setMiss(true);
        setTimeout(() => {
          setOpen([]);
          setMiss(false);
        }, 950);
      }
    }
  };

  const cols = cards.length <= 12 ? 'grid-cols-3 sm:grid-cols-4' : cards.length <= 16 ? 'grid-cols-4' : 'grid-cols-4 sm:grid-cols-6';
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <Progress value={matched.size} total={n} label="Số cặp đã tìm" />
        </div>
        <span className="tabular rounded-full bg-ivory-100 px-3 py-1 text-[13px] font-medium">Lượt lật: {moves}</span>
      </div>
      <div className={cn('grid gap-2 sm:gap-3', cols)}>
        {cards.map((c, k) => {
          const shown = open.includes(k) || matched.has(c.pair);
          const done = matched.has(c.pair);
          return (
            <button
              key={k}
              type="button"
              onClick={() => flip(k)}
              aria-label={shown ? c.text : `Thẻ úp số ${k + 1}`}
              className="aspect-[4/3] [perspective:800px]"
            >
              <span className={cn('preserve-3d relative block size-full transition-transform duration-300', shown && '[transform:rotateY(180deg)]')}>
                <span className="backface-hidden chalkboard absolute inset-0 grid place-items-center rounded-sm border-2 border-chalk-700 text-[22px] text-sun-500 shadow-sm">
                  ?
                </span>
                <span
                  className={cn(
                    'backface-hidden absolute inset-0 grid place-items-center overflow-hidden rounded-sm border-2 p-1.5 text-center text-[12.5px] font-semibold leading-tight [transform:rotateY(180deg)] sm:text-[14px]',
                    done ? 'border-positive bg-positive-soft text-positive' : miss && open.includes(k) ? 'animate-shake border-critical bg-critical-soft text-critical' : 'border-sky-600 bg-white text-navy-900',
                  )}
                >
                  <span className="line-clamp-4 break-words">{c.text}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex justify-end">
        <Button variant="ghost" onClick={() => onFinish({ moves, matched: matched.size })}>
          Dừng và nộp kết quả
        </Button>
      </div>
    </div>
  );
}

// ───────────────────────── Giải mã ô chữ ─────────────────────────

export function ScramblePlayer({ data, showFeedback, onFinish }: PlayerProps<'SCRAMBLE'>) {
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const item = data.items[i];
  const tiles = useMemo(() => [...scrambleWord(item.word)], [item]);
  const [used, setUsed] = useState<number[]>([]);
  const [verdict, setVerdict] = useState<null | boolean>(null);
  const report = useLiveReport();
  const target = item.word.replace(/\s/g, '').toLocaleUpperCase('vi');
  const built = used.map((k) => tiles[k]).join('');

  const next = (ans: string) => {
    const all = [...answers];
    all[i] = ans;
    setAnswers(all);
    report(Array.from(all, (x) => x ?? ''), i + 1 >= data.items.length);
    const ok = ans === target;
    setVerdict(ok);
    setTimeout(
      () => {
        if (i + 1 >= data.items.length) onFinish(all);
        else {
          setI(i + 1);
          setUsed([]);
          setVerdict(null);
        }
      },
      showFeedback ? 1500 : 300,
    );
  };

  const onKey = (e: KeyboardEvent) => {
    if (verdict !== null) return;
    if (e.key === 'Backspace') return setUsed((u) => u.slice(0, -1));
    if (e.key === 'Enter' && used.length === tiles.length) return next(built);
    const ch = e.key.toLocaleUpperCase('vi');
    if (ch.length !== 1) return;
    const k = tiles.findIndex((t, idx) => t === ch && !used.includes(idx));
    if (k >= 0) setUsed([...used, k]);
  };

  return (
    <div className="space-y-5 outline-none" tabIndex={0} onKeyDown={onKey} aria-label="Khu vực xếp chữ — có thể gõ bàn phím">
      <Progress value={i} total={data.items.length} />
      <div key={i} className="animate-pop rounded-sm border border-ivory-300 bg-white p-5 text-center shadow-paper">
        <p className="eyebrow">Gợi ý</p>
        <p className="mt-1 font-serif text-[20px] font-semibold text-navy-900">{item.hint}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-1.5" aria-label="Từ em đã xếp">
          {tiles.map((_, k) => (
            <button
              key={k}
              type="button"
              disabled={verdict !== null || k >= used.length}
              onClick={() => setUsed(used.filter((_, j) => j !== k))}
              className={cn(
                'grid size-10 place-items-center rounded-sm border-b-4 text-[18px] font-bold sm:size-12 sm:text-[22px]',
                k < used.length ? 'border-navy-900 bg-navy-100 text-navy-900' : 'border-ivory-300 bg-ivory-100 text-transparent',
                verdict === true && 'border-positive bg-positive-soft text-positive',
                verdict === false && 'animate-shake border-critical bg-critical-soft text-critical',
              )}
            >
              {built[k] ?? '·'}
            </button>
          ))}
        </div>
        {verdict === false && showFeedback && <p className="mt-3 text-sm text-critical">Đáp án đúng: {target}</p>}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {tiles.map((t, k) => (
          <button
            key={k}
            type="button"
            disabled={used.includes(k) || verdict !== null}
            onClick={() => setUsed([...used, k])}
            className="grid size-11 place-items-center rounded-sm border-b-4 border-amber-600 bg-sun-500 text-[20px] font-bold text-navy-950 shadow-sm transition-transform hover:-translate-y-0.5 disabled:translate-y-0 disabled:border-ivory-300 disabled:bg-ivory-200 disabled:text-ivory-300 sm:size-12"
          >
            {t}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="secondary" onClick={() => setUsed([])} disabled={!used.length || verdict !== null}>
          <RotateCcw aria-hidden className="size-4" /> Xếp lại
        </Button>
        <Button variant="ghost" onClick={() => next('')} disabled={verdict !== null}>
          Bỏ qua
        </Button>
        <Button onClick={() => next(built)} disabled={used.length !== tiles.length || verdict !== null}>
          Kiểm tra
        </Button>
      </div>
    </div>
  );
}

// ───────────────────────── Điền vào chỗ trống ─────────────────────────

export function FillBlankPlayer({ data, onFinish }: PlayerProps<'FILL_BLANK'>) {
  const parsed = useMemo(() => data.items.map((it) => parseFillText(it.text)), [data]);
  const [vals, setVals] = useState<string[][]>(() => parsed.map((p) => p.blanks.map(() => '')));
  const totalBlanks = parsed.reduce((t, p) => t + p.blanks.length, 0);
  const filled = vals.flat().filter((v) => v.trim()).length;
  useReportOnChange(vals);

  return (
    <div className="space-y-4">
      <Progress value={filled} total={totalBlanks} label="Số ô đã điền" />
      <ol className="space-y-3">
        {parsed.map((p, i) => (
          <li key={i} className="rounded-sm border border-ivory-300 bg-white p-4 text-[16px] leading-10">
            <span className="mr-2 font-serif font-semibold text-navy-900">{i + 1}.</span>
            {p.parts.map((part, j) => (
              <span key={j}>
                {part}
                {j < p.blanks.length && (
                  <input
                    aria-label={`Câu ${i + 1}, chỗ trống ${j + 1}`}
                    value={vals[i][j]}
                    onChange={(e) => setVals(vals.map((row, ri) => (ri === i ? row.map((v, cj) => (cj === j ? e.target.value : v)) : row)))}
                    className="mx-1 inline-block h-9 rounded-xs border-b-2 border-teal-600 bg-teal-100/50 px-2 text-center font-medium text-ink focus:bg-white focus:outline-none"
                    style={{ width: `${Math.min(16, Math.max(5, p.blanks[j].split('|')[0].length + 2))}ch` }}
                    autoComplete="off"
                  />
                )}
              </span>
            ))}
          </li>
        ))}
      </ol>
      <div className="flex justify-end">
        <Button onClick={() => onFinish(vals)} disabled={!filled}>
          Nộp bài {filled < totalBlanks ? `(${filled}/${totalBlanks} ô)` : ''}
        </Button>
      </div>
    </div>
  );
}

// ───────────────────────── Sắp xếp thứ tự ─────────────────────────

export function OrderingPlayer({ data, showFeedback, onFinish }: PlayerProps<'ORDERING'>) {
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<number[][]>([]);
  const item = data.items[i];
  const initial = useMemo(() => {
    const idx = item.steps.map((_, k) => k);
    let s = shuffle(idx);
    for (let t = 0; t < 5 && idx.length > 1 && s.every((v, k) => v === k); t++) s = shuffle(idx);
    return s;
  }, [item]);
  const [order, setOrder] = useState<number[]>(initial);
  const [checked, setChecked] = useState(false);
  const report = useLiveReport();
  useEffect(() => {
    setOrder(initial);
    setChecked(false);
  }, [initial]);

  const move = (k: number, d: -1 | 1) => {
    const j = k + d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[k], next[j]] = [next[j], next[k]];
    setOrder(next);
  };

  const submit = () => {
    const all = [...answers];
    all[i] = order;
    setAnswers(all);
    report(Array.from(all, (x) => x ?? []), i + 1 >= data.items.length);
    setChecked(true);
    setTimeout(
      () => {
        if (i + 1 >= data.items.length) onFinish(all);
        else setI(i + 1);
      },
      showFeedback ? 1800 : 300,
    );
  };

  return (
    <div className="space-y-4">
      <Progress value={i} total={data.items.length} />
      <div key={i} className="animate-pop rounded-sm border border-ivory-300 bg-white p-4 shadow-paper sm:p-5">
        <p className="font-serif text-[19px] font-semibold text-navy-900">{item.prompt}</p>
        <p className="mt-1 text-[13px] text-muted">Dùng nút mũi tên để đưa từng bước lên/xuống cho đúng thứ tự.</p>
        <ol className="mt-4 space-y-2">
          {order.map((stepIdx, k) => {
            const right = checked && showFeedback ? stepIdx === k : null;
            return (
              <li
                key={stepIdx}
                className={cn(
                  'flex items-center gap-2 rounded-sm border-2 bg-ivory-50 py-1.5 pl-3 pr-1.5 transition-colors',
                  right === true && 'border-positive bg-positive-soft',
                  right === false && 'border-critical bg-critical-soft',
                  right === null && 'border-ivory-300',
                )}
              >
                <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-coral-600 text-[13px] font-bold text-white">{k + 1}</span>
                <span className="min-w-0 flex-1 break-words text-[14.5px]">{item.steps[stepIdx]}</span>
                <span className="flex shrink-0 flex-col sm:flex-row">
                  <button type="button" onClick={() => move(k, -1)} disabled={k === 0 || checked} aria-label="Đưa lên" className="grid size-9 place-items-center rounded-xs text-muted hover:bg-ivory-200 hover:text-ink disabled:opacity-30">
                    <ArrowUp aria-hidden className="size-4" />
                  </button>
                  <button type="button" onClick={() => move(k, 1)} disabled={k === order.length - 1 || checked} aria-label="Đưa xuống" className="grid size-9 place-items-center rounded-xs text-muted hover:bg-ivory-200 hover:text-ink disabled:opacity-30">
                    <ArrowDown aria-hidden className="size-4" />
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="flex justify-end">
        <Button onClick={submit} disabled={checked}>
          {i + 1 >= data.items.length ? 'Nộp bài' : 'Kiểm tra & tiếp tục'}
        </Button>
      </div>
    </div>
  );
}

// ───────────────────────── Thẻ ghi nhớ ─────────────────────────

export function FlashcardsPlayer({ data, onFinish }: PlayerProps<'FLASHCARDS'>) {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<boolean[]>([]);
  const card = data.cards[i];

  const mark = (k: boolean) => {
    const next = [...known];
    next[i] = k;
    setKnown(next);
    if (i + 1 >= data.cards.length) onFinish(next);
    else {
      setI(i + 1);
      setFlipped(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Progress value={i} total={data.cards.length} />
      <button type="button" onClick={() => setFlipped((f) => !f)} className="block aspect-[3/2] w-full [perspective:1200px]" aria-label={flipped ? 'Mặt sau — bấm để lật lại' : 'Mặt trước — bấm để lật'}>
        <span className={cn('preserve-3d relative block size-full transition-transform duration-500', flipped && '[transform:rotateY(180deg)]')}>
          <span className="backface-hidden chalkboard absolute inset-0 flex flex-col items-center justify-center rounded-sm p-6 text-center shadow-paper">
            <span className="eyebrow !text-sun-500">Thẻ {i + 1}</span>
            <span className="mt-2 font-serif text-[22px] font-semibold leading-8 text-ivory-50 sm:text-[26px]">{card.front}</span>
            <span className="mt-4 text-[12px] text-ivory-50/60">Bấm để lật thẻ</span>
          </span>
          <span className="backface-hidden absolute inset-0 flex items-center justify-center overflow-auto rounded-sm border-2 border-amber-600 bg-sun-100 p-6 text-center text-[17px] leading-7 text-ink shadow-paper [transform:rotateY(180deg)] sm:text-[19px]">
            {card.back}
          </span>
        </span>
      </button>
      <div className={cn('grid grid-cols-2 gap-3 transition-opacity', flipped ? 'opacity-100' : 'pointer-events-none opacity-40')}>
        <Button variant="secondary" onClick={() => mark(false)} disabled={!flipped} className="h-12">
          <RotateCcw aria-hidden className="size-4" /> Cần ôn lại
        </Button>
        <Button onClick={() => mark(true)} disabled={!flipped} className="h-12 bg-leaf-600 hover:bg-leaf-600/90">
          <Check aria-hidden className="size-4" /> Đã thuộc
        </Button>
      </div>
    </div>
  );
}

// ───────────────────────── Bộ chọn trình chơi ─────────────────────────

export function TemplatePlayer({ template, data, showFeedback, onFinish }: { template: GameTemplate; data: GameData; showFeedback: boolean; onFinish: (a: unknown) => void }) {
  const p = { showFeedback, onFinish } as const;
  switch (template) {
    case 'QUIZ':
      return <QuizPlayer data={data as GameDataMap['QUIZ']} {...p} />;
    case 'TRUE_FALSE':
      return <TrueFalsePlayer data={data as GameDataMap['TRUE_FALSE']} {...p} />;
    case 'MATCHING':
      return <MatchingPlayer data={data as GameDataMap['MATCHING']} {...p} />;
    case 'MEMORY':
      return <MemoryPlayer data={data as GameDataMap['MEMORY']} {...p} />;
    case 'SCRAMBLE':
      return <ScramblePlayer data={data as GameDataMap['SCRAMBLE']} {...p} />;
    case 'FILL_BLANK':
      return <FillBlankPlayer data={data as GameDataMap['FILL_BLANK']} {...p} />;
    case 'ORDERING':
      return <OrderingPlayer data={data as GameDataMap['ORDERING']} {...p} />;
    case 'FLASHCARDS':
      return <FlashcardsPlayer data={data as GameDataMap['FLASHCARDS']} {...p} />;
    case 'BALLOONS':
    case 'RAIN':
    case 'WHACK':
      return <ReflexQuizPlayer mode={template} data={data as GameDataMap['BALLOONS']} {...p} />;
    case 'SPOT':
      return <SpotPlayer data={data as GameDataMap['SPOT']} {...p} />;
    case 'TYPE_ANSWER':
      return <TypeAnswerPlayer data={data as GameDataMap['TYPE_ANSWER']} {...p} />;
    case 'SORT':
      return <SortPlayer data={data as GameDataMap['SORT']} {...p} />;
    case 'WORD_GUESS':
      return <WordGuessPlayer data={data as GameDataMap['WORD_GUESS']} {...p} />;
    case 'SENTENCE':
      return <SentencePlayer data={data as GameDataMap['SENTENCE']} {...p} />;
  }
}

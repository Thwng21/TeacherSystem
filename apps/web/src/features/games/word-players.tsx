'use client';

/**
 * Ba trò chơi từng lượt có đồng hồ, cùng khung với "Trả lời nhanh" / "Truy tìm":
 * Phân loại nhanh (SORT), Đoán ô chữ (WORD_GUESS), Xếp câu (SENTENCE).
 * Điểm thi đua chỉ để vui; điểm thang 10 do máy chủ chấm lại bằng gradeGame từ dữ liệu học sinh gửi lên.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eraser, Heart, Timer, Undo2, X } from 'lucide-react';
import {
  DEFAULT_GUESS_LIVES,
  guessKey,
  isGuessable,
  joinTokens,
  normalizeAnswer,
  replayGuess,
  sentenceTokens,
  shuffle,
  sortCards,
  type GameAnswerMap,
  type GameDataMap,
} from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { Hud, Summary, useRounds } from './reflex-players';

/** Dòng báo kết quả lượt (sai / hết giờ) kèm đáp án đúng. */
function Missed({ timeout, answer, show }: { timeout: boolean; answer: string; show: boolean }) {
  return (
    <p className="flex animate-pop flex-wrap items-center gap-1.5 rounded-xs bg-ivory-100 px-3 py-2 text-[14px]">
      {timeout ? <Timer aria-hidden className="size-4 text-critical" /> : <X aria-hidden className="size-4 text-critical" />}
      <span className="font-semibold text-critical">{timeout ? 'Hết giờ!' : 'Chưa đúng.'}</span>
      {show && (
        <>
          Đáp án: <b className="text-positive">{answer}</b>
        </>
      )}
    </p>
  );
}

// ───────────────────────────── Phân loại nhanh ─────────────────────────────

const BUCKET = [
  { box: 'border-sky-600 bg-sky-100 text-sky-600', solid: 'bg-sky-600' },
  { box: 'border-coral-600 bg-coral-100 text-coral-600', solid: 'bg-coral-600' },
  { box: 'border-leaf-600 bg-leaf-100 text-leaf-600', solid: 'bg-leaf-600' },
  { box: 'border-grape-600 bg-grape-100 text-grape-600', solid: 'bg-grape-600' },
];

export function SortPlayer({ data, showFeedback, onFinish }: { data: GameDataMap['SORT']; showFeedback: boolean; onFinish: (a: GameAnswerMap['SORT']) => void }) {
  const cards = useMemo(() => sortCards(data.groups), [data.groups]);
  const g = useRounds({ count: cards.length, seconds: data.secondsPerItem || 8, showFeedback, answer: (id) => cards[id].group, onFinish });
  const groups = data.groups;

  // Phím 1–4 chọn nhóm
  const pickRef = useRef(g.pick);
  pickRef.current = g.pick;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= groups.length && !e.ctrlKey && !e.metaKey && !e.altKey) pickRef.current(n - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [groups.length]);

  if (g.done) return <Summary score={g.score} correct={g.correct} total={cards.length} best={g.best} onDone={g.finish} />;
  const card = cards[g.id];
  const rv = g.reveal;
  return (
    <div className="space-y-3">
      <Hud
        label="Thẻ này thuộc nhóm nào?"
        target={<span className={cn('inline-block', rv && !rv.ok && 'animate-shake')}>{card.text}</span>}
        index={g.r}
        total={cards.length}
        leftMs={g.leftMs}
        totalMs={g.totalMs}
        score={g.score}
        combo={g.combo}
        flash={g.flash}
        sound={g.sound}
      />
      <div className={cn('grid gap-3', groups.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2')}>
        {groups.map((grp, gi) => {
          const c = BUCKET[gi % BUCKET.length];
          const right = rv && gi === rv.answer && (rv.ok || showFeedback);
          const wrong = rv && rv.k === gi && !rv.ok;
          return (
            <button
              key={gi}
              type="button"
              disabled={!!rv}
              onClick={() => g.pick(gi)}
              className={cn(
                'relative flex min-h-24 flex-col items-center justify-center gap-1 rounded-sm border-2 px-3 py-4 text-center shadow-sm transition-all active:scale-95 sm:min-h-32',
                c.box,
                !rv && 'hover:-translate-y-0.5 hover:shadow-md',
                right && 'scale-[1.03] border-positive bg-positive-soft text-positive ring-4 ring-positive/25',
                wrong && 'animate-shake border-critical bg-critical-soft text-critical',
                rv && !right && !wrong && 'opacity-50',
              )}
            >
              <span className={cn('tabular grid size-6 place-items-center rounded-full text-[12px] font-bold text-white', right ? 'bg-positive' : wrong ? 'bg-critical' : c.solid)}>{gi + 1}</span>
              <span className="break-words font-serif text-[18px] font-semibold leading-6 sm:text-[20px]">{grp.name}</span>
              {right && <Check aria-hidden className="absolute right-2 top-2 size-5" />}
            </button>
          );
        })}
      </div>
      {rv && !rv.ok ? (
        <Missed timeout={rv.k === null} answer={groups[card.group]?.name ?? ''} show={showFeedback} />
      ) : (
        <p className="text-center text-[12.5px] text-muted">Bấm nhóm đúng — hoặc nhấn phím 1{groups.length > 1 ? `–${groups.length}` : ''} trên bàn phím</p>
      )}
    </div>
  );
}

// ───────────────────────────── Đoán ô chữ ─────────────────────────────

const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
const DIGITS = '0123456789'.split('');

export function WordGuessPlayer({ data, showFeedback, onFinish }: { data: GameDataMap['WORD_GUESS']; showFeedback: boolean; onFinish: (a: GameAnswerMap['WORD_GUESS']) => void }) {
  const items = data.items;
  const lives = data.lives ?? DEFAULT_GUESS_LIVES;
  const texts = useRef<string[]>(items.map(() => ''));
  const g = useRounds({ count: items.length, seconds: data.secondsPerItem || 60, showFeedback, answer: () => 1, onFinish: () => onFinish(texts.current), progress: () => [...texts.current] });
  const [guesses, setGuesses] = useState('');
  const item = items[g.id];

  useEffect(() => setGuesses(''), [g.r]);

  const state = replayGuess(item.answer, guesses, lives);
  const hasDigits = [...item.answer].some((ch) => /[0-9]/.test(ch));
  const keys = hasDigits ? [...LETTERS, ...DIGITS] : LETTERS;

  const guess = (ch: string) => {
    if (g.reveal || g.done) return;
    const k = guessKey(ch);
    if (!/^[a-z0-9]$/.test(k) || state.revealed.has(k)) return;
    const next = guesses + k;
    setGuesses(next);
    texts.current[g.id] = next;
    const r = replayGuess(item.answer, next, lives);
    if (r.solved) g.pick(1);
    else if (r.wrong >= lives) g.pick(0);
    else if (r.wrong > state.wrong) g.sound.play('bad');
  };
  const guessRef = useRef(guess);
  guessRef.current = guess;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
      guessRef.current(e.key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (g.done) return <Summary score={g.score} correct={g.correct} total={items.length} best={g.best} onDone={g.finish} />;
  const rv = g.reveal;
  const showAll = !!rv && (rv.ok || showFeedback);
  const words = item.answer.split(/(\s+)/);
  return (
    <div className="space-y-3">
      <Hud label="Gợi ý" target={item.hint} index={g.r} total={items.length} leftMs={g.leftMs} totalMs={g.totalMs} score={g.score} combo={g.combo} flash={g.flash} sound={g.sound} />
      <div className={cn('rounded-sm border-2 bg-white px-3 py-5 sm:px-6', !rv ? 'border-amber-600/40' : rv.ok ? 'border-positive bg-positive-soft/30' : 'animate-shake border-critical bg-critical-soft/30')}>
        <div className="flex items-center justify-center gap-1" aria-label={`Còn ${lives - state.wrong} mạng`}>
          {Array.from({ length: lives }, (_, i) => (
            <Heart key={i} aria-hidden className={cn('size-5 transition-all', i < lives - state.wrong ? 'fill-coral-600 text-coral-600' : 'scale-75 text-ivory-300')} />
          ))}
        </div>
        {/* Ô chữ: mỗi từ một cụm không bị ngắt giữa chừng */}
        <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-3" aria-live="polite">
          {words.map((w, wi) =>
            /^\s+$/.test(w) || !w ? null : (
              <span key={wi} className="flex gap-1">
                {[...w].map((ch, ci) => {
                  const open = !isGuessable(ch) || state.revealed.has(guessKey(ch));
                  const late = !open && showAll;
                  return (
                    <span
                      key={ci}
                      className={cn(
                        'grid h-11 w-9 place-items-center rounded-xs border-b-4 text-[22px] font-bold uppercase sm:h-12 sm:w-10 sm:text-[24px]',
                        !isGuessable(ch) ? 'border-transparent text-muted' : open ? 'animate-pop border-amber-600 bg-sun-100 text-navy-900' : late ? 'border-critical bg-critical-soft text-critical' : 'border-navy-700 bg-ivory-100 text-transparent',
                      )}
                    >
                      {open || late ? ch : '·'}
                    </span>
                  );
                })}
              </span>
            ),
          )}
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-[repeat(13,minmax(0,1fr))]" role="group" aria-label="Bàn phím chữ cái">
        {keys.map((k) => {
          const used = state.revealed.has(k);
          const hit = used && [...item.answer].some((ch) => isGuessable(ch) && guessKey(ch) === k);
          return (
            <button
              key={k}
              type="button"
              disabled={used || !!rv}
              onClick={() => guess(k)}
              aria-label={`Chữ ${k.toUpperCase()}`}
              className={cn(
                'h-11 rounded-xs border text-[17px] font-bold uppercase transition-all active:scale-90',
                !used ? 'border-ivory-300 bg-white text-navy-900 shadow-sm hover:border-amber-600 hover:bg-sun-100' : hit ? 'border-positive bg-positive text-white' : 'border-ivory-200 bg-ivory-100 text-subtle line-through',
              )}
            >
              {k}
            </button>
          );
        })}
      </div>
      {rv && !rv.ok ? (
        <Missed timeout={rv.k === null} answer={item.answer} show={showFeedback} />
      ) : (
        <p className="text-center text-[12.5px] text-muted">Bấm chữ cái hoặc gõ trên bàn phím · không cần dấu: “a” lật cả á, à, â, ă…</p>
      )}
    </div>
  );
}

// ───────────────────────────── Xếp câu ─────────────────────────────

/** Xáo các mảnh sao cho khác thứ tự đúng (nếu có thể). */
function scramble(tokens: string[]): number[] {
  const idx = tokens.map((_, i) => i);
  if (tokens.length < 2) return idx;
  for (let t = 0; t < 8; t++) {
    const s = shuffle(idx);
    if (s.some((v, i) => normalizeAnswer(tokens[v]) !== normalizeAnswer(tokens[i]))) return s;
  }
  return [...idx].reverse();
}

export function SentencePlayer({ data, showFeedback, onFinish }: { data: GameDataMap['SENTENCE']; showFeedback: boolean; onFinish: (a: GameAnswerMap['SENTENCE']) => void }) {
  const items = data.items;
  const orders = useRef<number[][]>(items.map(() => []));
  const g = useRounds({ count: items.length, seconds: data.secondsPerItem || 30, showFeedback, answer: () => 1, onFinish: () => onFinish(orders.current), progress: () => orders.current.map((o) => [...o]) });
  const item = items[g.id];
  const tokens = useMemo(() => sentenceTokens(item.sentence), [item]);
  const pool = useMemo(() => scramble(tokens), [tokens]);
  const [placed, setPlaced] = useState<number[]>([]);

  useEffect(() => setPlaced([]), [g.r]);

  const rv = g.reveal;
  const set = (next: number[]) => {
    if (rv) return;
    setPlaced(next);
    orders.current[g.id] = next;
  };
  const check = () => {
    if (rv || placed.length !== tokens.length) return;
    const ok = placed.every((v, j) => normalizeAnswer(tokens[v]) === normalizeAnswer(tokens[j]));
    g.pick(ok ? 1 : 0);
  };
  const checkRef = useRef(check);
  checkRef.current = check;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') checkRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (g.done) return <Summary score={g.score} correct={g.correct} total={items.length} best={g.best} onDone={g.finish} />;
  const full = placed.length === tokens.length;
  const chip = 'select-none rounded-sm border-2 px-3 py-2 text-[17px] font-semibold leading-6 shadow-sm transition-all active:scale-95';
  return (
    <div className="space-y-3">
      <Hud
        label={item.prompt?.trim() ? 'Ghép các mảnh thành câu đúng' : 'Ghép các mảnh theo đúng thứ tự'}
        target={item.prompt?.trim() || `${tokens.length} mảnh`}
        index={g.r}
        total={items.length}
        leftMs={g.leftMs}
        totalMs={g.totalMs}
        score={g.score}
        combo={g.combo}
        flash={g.flash}
        sound={g.sound}
      />
      {/* Dòng ghép câu */}
      <div
        className={cn(
          'flex min-h-20 flex-wrap content-start items-center gap-2 rounded-sm border-2 border-dashed p-3',
          !rv ? 'border-rose-600/40 bg-white' : rv.ok ? 'border-solid border-positive bg-positive-soft/40' : 'animate-shake border-solid border-critical bg-critical-soft/40',
        )}
        aria-label="Câu đang ghép"
      >
        {placed.length === 0 && <span className="px-1 text-[14px] text-subtle">Bấm các mảnh bên dưới theo đúng thứ tự…</span>}
        {placed.map((v, j) => (
          <button key={`${v}-${j}`} type="button" disabled={!!rv} onClick={() => set(placed.filter((_, x) => x !== j))} title="Bấm để bỏ mảnh này ra" className={cn(chip, 'animate-pop border-rose-600 bg-rose-100 text-navy-900 hover:bg-rose-600/20')}>
            {tokens[v]}
          </button>
        ))}
      </div>
      {/* Các mảnh còn lại */}
      <div className="flex min-h-14 flex-wrap justify-center gap-2" role="group" aria-label="Các mảnh">
        {pool.map((v) => {
          const used = placed.includes(v);
          return (
            <button
              key={v}
              type="button"
              disabled={used || !!rv}
              onClick={() => set([...placed, v])}
              className={cn(chip, used ? 'border-dashed border-ivory-300 bg-ivory-100 text-transparent shadow-none' : 'border-ivory-300 bg-white text-navy-900 hover:-translate-y-0.5 hover:border-rose-600')}
            >
              {tokens[v]}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button variant="secondary" size="sm" disabled={!placed.length || !!rv} onClick={() => set(placed.slice(0, -1))}>
          <Undo2 aria-hidden className="size-4" /> Bỏ mảnh cuối
        </Button>
        <Button variant="secondary" size="sm" disabled={!placed.length || !!rv} onClick={() => set([])}>
          <Eraser aria-hidden className="size-4" /> Xếp lại
        </Button>
        <Button size="sm" disabled={!full || !!rv} onClick={check} className="bg-rose-600 hover:bg-rose-600/90">
          <Check aria-hidden className="size-4" /> Kiểm tra (Enter)
        </Button>
      </div>
      {rv && !rv.ok && <Missed timeout={rv.k === null} answer={joinTokens(tokens)} show={showFeedback} />}
    </div>
  );
}

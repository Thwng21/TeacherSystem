'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Clock, Play, RotateCcw, Star, X } from 'lucide-react';
import { GAME_TEMPLATE_INFO, gameItemCount, type GameData, type GameResult, type GameTemplate } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { TemplatePlayer } from './players';
import { COLOR, TEMPLATE_ICON } from './templates';

export type RunnerResult = GameResult & { showAnswers: boolean };

function Stars({ score }: { score: number }) {
  const n = score >= 9 ? 3 : score >= 7 ? 2 : score >= 5 ? 1 : 0;
  return (
    <div className="flex justify-center gap-1" aria-label={`${n} trên 3 sao`}>
      {[0, 1, 2].map((i) => (
        <Star key={i} aria-hidden className={cn('size-10 transition-transform', i < n ? 'scale-110 fill-sun-500 text-sun-500' : 'fill-ivory-200 text-ivory-300')} style={{ transitionDelay: `${i * 120}ms` }} />
      ))}
    </div>
  );
}

function praise(score: number): string {
  if (score >= 9) return 'Xuất sắc! Em nắm bài rất chắc.';
  if (score >= 7) return 'Tốt lắm! Chỉ còn vài chỗ cần xem lại.';
  if (score >= 5) return 'Khá rồi! Ôn lại các câu sai rồi thử lần nữa nhé.';
  return 'Đừng nản! Xem lại đáp án và chơi lại để tiến bộ.';
}

export function ResultView({ result, seconds, onReplay, replayLabel }: { result: RunnerResult; seconds: number; onReplay?: () => void; replayLabel?: string }) {
  return (
    <div className="animate-pop space-y-6">
      <div className="rounded-sm border border-ivory-300 bg-white px-5 py-7 text-center shadow-paper">
        <Stars score={result.score} />
        <p className="mt-3 font-serif text-[48px] font-semibold leading-none text-navy-900">
          {result.score.toLocaleString('vi-VN')}
          <span className="text-[22px] text-subtle">/10</span>
        </p>
        <p className="mt-2 text-[15px] text-muted">{praise(result.score)}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2 text-[13px]">
          <span className="rounded-full bg-positive-soft px-3 py-1 text-positive">
            <b>{result.correct}</b>/{result.total} đúng
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-ivory-100 px-3 py-1 text-muted">
            <Clock aria-hidden className="size-3.5" /> {Math.floor(seconds / 60)} phút {seconds % 60} giây
          </span>
        </div>
        {onReplay && (
          <Button className="mt-5" onClick={onReplay}>
            <RotateCcw aria-hidden className="size-4" /> {replayLabel ?? 'Chơi lại'}
          </Button>
        )}
      </div>

      {result.showAnswers && result.items.length > 0 && (
        <div>
          <h3 className="eyebrow mb-2">Xem lại từng câu</h3>
          <ol className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
            {result.items.map((it, i) => (
              <li key={i} className="flex gap-3 px-4 py-3 text-[14px]">
                <span className={cn('grid size-6 shrink-0 place-items-center rounded-full text-white', it.correct ? 'bg-positive' : 'bg-critical')}>
                  {it.correct ? <Check aria-label="Đúng" className="size-3.5" /> : <X aria-label="Sai" className="size-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="break-words">
                    <span className="text-subtle">Đáp án: </span>
                    <b>{it.expected}</b>
                  </div>
                  {!it.correct && (
                    <div className="break-words text-[13px] text-critical">
                      <span className="text-subtle">Em chọn: </span>
                      {it.given}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/**
 * Khung chơi: giới thiệu → chơi → kết quả.
 * `grade` do nơi dùng cung cấp: học sinh gọi API (máy chủ chấm), giáo viên chơi thử thì chấm tại chỗ.
 */
export function GameRunner({
  title,
  description,
  template,
  data,
  showFeedback,
  grade,
  canReplay = true,
  replayNote,
  startLabel = 'Bắt đầu chơi',
  disabledReason,
}: {
  title: string;
  description?: string | null;
  template: GameTemplate;
  data: GameData;
  showFeedback: boolean;
  grade: (answers: unknown, seconds: number) => Promise<RunnerResult>;
  canReplay?: boolean;
  replayNote?: string;
  startLabel?: string;
  disabledReason?: string | null;
}) {
  const info = GAME_TEMPLATE_INFO[template];
  const Icon = TEMPLATE_ICON[template];
  const color = COLOR[info.color];
  const [phase, setPhase] = useState<'intro' | 'playing' | 'grading' | 'done'>('intro');
  const [result, setResult] = useState<RunnerResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [round, setRound] = useState(0);
  const started = useRef(0);
  const [seconds, setSeconds] = useState(0);
  const playBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (phase === 'playing') playBox.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [phase, round]);

  const start = () => {
    started.current = Date.now();
    setResult(null);
    setError(null);
    setRound((r) => r + 1);
    setPhase('playing');
  };

  const finish = async (answers: unknown) => {
    const secs = Math.round((Date.now() - started.current) / 1000);
    setSeconds(secs);
    setPhase('grading');
    try {
      setResult(await grade(answers, secs));
      setPhase('done');
    } catch (e) {
      setError(e);
      setPhase('done');
    }
  };

  if (phase === 'intro') {
    return (
      <div className="overflow-hidden rounded-sm border border-ivory-300 bg-white shadow-paper">
        <div className={cn('relative px-6 py-8 text-white sm:px-10', color.bg)}>
          <div aria-hidden className="absolute inset-0 opacity-15 [background-image:radial-gradient(#fff_1.5px,transparent_1.5px)] [background-size:22px_22px]" />
          <div className="relative flex items-start gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/20">
              <Icon aria-hidden className="size-8" />
            </span>
            <div className="min-w-0">
              <p className="text-[12px] font-semibold uppercase tracking-wider text-white/85">{info.name}</p>
              <h2 className="mt-1 break-words font-serif text-[26px] font-semibold leading-8">{title}</h2>
            </div>
          </div>
        </div>
        <div className="space-y-4 px-6 py-6 sm:px-10">
          {description && <p className="whitespace-pre-line text-[15px] text-ink">{description}</p>}
          <p className="text-[14px] text-muted">{info.description}</p>
          <div className="flex flex-wrap gap-2 text-[13px]">
            <span className={cn('rounded-full px-3 py-1', color.soft, color.text)}>{gameItemCount(template, data)} mục</span>
            {'secondsPerItem' in data && data.secondsPerItem ? <span className="rounded-full bg-ivory-100 px-3 py-1 text-muted">{data.secondsPerItem} giây mỗi câu</span> : null}
            {replayNote && <span className="rounded-full bg-ivory-100 px-3 py-1 text-muted">{replayNote}</span>}
          </div>
          {disabledReason ? (
            <p className="rounded-xs bg-warning-soft px-3 py-2 text-[14px] text-warning">{disabledReason}</p>
          ) : (
            <Button onClick={start} className="h-12 px-6 text-[15px]">
              <Play aria-hidden className="size-4 fill-current" /> {startLabel}
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (phase === 'playing') {
    return (
      <div
        key={round}
        // Đưa khung chơi lên sát đầu màn hình để điện thoại thấy trọn câu hỏi + sân chơi
        ref={playBox}
        className="scroll-mt-20"
      >
        <TemplatePlayer template={template} data={data} showFeedback={showFeedback} onFinish={finish} />
      </div>
    );
  }

  if (phase === 'grading') {
    return <div className="grid min-h-60 place-items-center text-muted">Đang chấm điểm…</div>;
  }

  if (error || !result) {
    return (
      <div className="space-y-4">
        <ErrorState error={error} />
        <Button variant="secondary" onClick={() => setPhase('intro')}>
          Quay lại
        </Button>
      </div>
    );
  }

  return <ResultView result={result} seconds={seconds} onReplay={canReplay ? start : undefined} />;
}

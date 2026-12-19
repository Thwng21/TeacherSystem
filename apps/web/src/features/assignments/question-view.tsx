'use client';

import { Check, X } from 'lucide-react';
import { noteParts, parseBlanks, QUESTION_TYPE_INFO, type AssessmentQuestion, type PublicQuestion, type QuestionAnswer, type QuestionGrade } from '@teacheros/shared';
import { cn } from '@/lib/cn';
import { QImg } from './question-image';
import { fmtScore } from './shared-ui';

const L = (i: number) => String.fromCharCode(65 + i);

/** Tiêu đề câu: số câu + dạng + điểm */
export function QuestionHead({ index, type, points, extra }: { index: number; type: AssessmentQuestion['type']; points: number; extra?: React.ReactNode }) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <span className="rounded-xs bg-navy-900 px-2 py-0.5 font-serif text-[14px] font-semibold text-ivory-50">Câu {index + 1}</span>
      <span className="text-[12px] font-medium text-muted">{QUESTION_TYPE_INFO[type].short}</span>
      <span className="text-[12px] text-subtle">· {fmtScore(points)} điểm</span>
      {extra && <span className="ml-auto">{extra}</span>}
    </div>
  );
}

/** Tên phần, hiện ở câu đầu tiên của mỗi phần (đề tạo từ mẫu). */
export function QuestionContext({ list, index, tag: Tag = 'div' }: { list: { section?: string }[]; index: number; tag?: 'div' | 'li' }) {
  const title = list[index]?.section?.trim();
  if (!title || (index > 0 && list[index - 1]?.section?.trim() === title)) return null;
  return (
    <Tag className="list-none pt-2">
      <h3 className="border-b-2 border-navy-900 pb-1 font-serif text-[17px] font-semibold text-navy-900">{title}</h3>
    </Tag>
  );
}

/** Đoạn dẫn dùng chung in trước câu: hướng dẫn, bài đọc, hội thoại… */
export function QuestionIntro({ text }: { text?: string }) {
  if (!text?.trim()) return null;
  return <div className="mb-3 whitespace-pre-wrap break-words rounded-xs border-l-4 border-sky-600 bg-sky-100/40 px-3 py-2 text-[14.5px] leading-7 text-ink">{text}</div>;
}

/** Khung chú thích của câu (lưu ý, gợi ý…): khung viền vàng nhạt, in phía trên hoặc phía dưới câu theo q.notePos. */
export function QuestionNote({ q, at, start = false }: { q: { note?: string; notePos?: 'middle' | 'below'; noteSection?: number }; at: 'above' | 'middle' | 'below'; start?: boolean }) {
  // Khung của phần luôn ở trên câu; khung riêng của câu theo vị trí đã chọn (trên / giữa câu hỏi và trả lời / dưới)
  const { section, question } = noteParts(q, start);
  const pos = q.notePos ?? 'above';
  const boxes = at === 'above' ? [...section, ...(pos === 'above' ? question : [])] : pos === at ? question : [];
  if (!boxes.length) return null;
  return (
    <div className={at === 'below' ? 'mt-3 space-y-2' : at === 'middle' ? 'mb-3 mt-1 space-y-2' : 'mb-3 space-y-2'}>
      {boxes.map((b, i) => (
        <div key={i} className="whitespace-pre-wrap break-words rounded-xs border-2 border-amber-600/40 bg-amber-100/50 px-3 py-2 text-[14px] leading-6 text-ink">
          {b}
        </div>
      ))}
    </div>
  );
}

/** Học sinh trả lời một câu. */
export function AnswerInput({ q, value, onChange, disabled }: { q: PublicQuestion; value: QuestionAnswer | undefined; onChange: (v: QuestionAnswer) => void; disabled?: boolean }) {
  switch (q.type) {
    case 'SINGLE_CHOICE':
    case 'MULTIPLE_CHOICE': {
      const multi = q.type === 'MULTIPLE_CHOICE';
      const picked = multi ? (Array.isArray(value) ? (value as number[]) : []) : typeof value === 'number' ? [value] : [];
      return (
        <div className="grid gap-2 sm:grid-cols-2">
          {multi && <p className="text-[12.5px] text-muted sm:col-span-2">Có thể chọn nhiều đáp án. Chọn sai sẽ bị trừ điểm.</p>}
          {q.options.map((o, i) => {
            const on = picked.includes(o.key);
            return (
              <button
                key={o.key}
                type="button"
                disabled={disabled}
                aria-pressed={on}
                onClick={() => onChange(multi ? (on ? picked.filter((x) => x !== o.key) : [...picked, o.key]) : on ? null : o.key)}
                className={cn(
                  'flex min-h-11 items-start gap-3 rounded-sm border px-3 py-2.5 text-left text-[14.5px] transition-colors disabled:cursor-not-allowed',
                  on ? 'border-sky-600 bg-sky-100 font-medium text-navy-900' : 'border-ivory-300 bg-white hover:border-navy-300',
                )}
              >
                <span className={cn('grid size-6 shrink-0 place-items-center text-[12px] font-bold', multi ? 'rounded-xs' : 'rounded-full', on ? 'bg-sky-600 text-white' : 'bg-ivory-200 text-muted')}>
                  {L(i)}
                </span>
                <span className="min-w-0 flex-1">
                  {o.text && <span className="block whitespace-pre-wrap break-words">{o.text}</span>}
                  {o.image && <QImg id={o.image} className="mt-1 max-h-40 w-auto" alt={`Hình phương án ${L(i)}`} />}
                </span>
              </button>
            );
          })}
        </div>
      );
    }
    case 'TRUE_FALSE': {
      const arr = Array.isArray(value) ? (value as (boolean | null)[]) : [];
      const set = (i: number, v: boolean) => {
        const next = q.statements.map((_, j) => (j === i ? (arr[i] === v ? null : v) : (arr[j] ?? null)));
        onChange(next);
      };
      return (
        <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
          {q.statements.map((s, i) => (
            <li key={i} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center">
              <span className="min-w-0 flex-1 text-[14.5px]">
                <b className="mr-1">{String.fromCharCode(97 + i)})</b>
                <span className="whitespace-pre-wrap break-words">{s}</span>
              </span>
              <span className="flex shrink-0 gap-1.5">
                {[true, false].map((v) => (
                  <button
                    key={String(v)}
                    type="button"
                    disabled={disabled}
                    aria-pressed={arr[i] === v}
                    onClick={() => set(i, v)}
                    className={cn(
                      'h-9 w-16 rounded-xs border text-[13px] font-semibold transition-colors',
                      arr[i] === v ? (v ? 'border-leaf-600 bg-leaf-600 text-white' : 'border-coral-600 bg-coral-600 text-white') : 'border-ivory-300 bg-white text-muted hover:border-navy-300',
                    )}
                  >
                    {v ? 'Đúng' : 'Sai'}
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ul>
      );
    }
    case 'FILL_BLANK': {
      const arr = Array.isArray(value) ? (value as string[]) : [];
      return (
        <p className="rounded-sm border border-ivory-300 bg-white px-3 py-3 text-[15px] leading-9">
          {q.parts.map((part, i) => (
            <span key={i}>
              <span className="whitespace-pre-wrap">{part}</span>
              {i < q.blanks && (
                <input
                  aria-label={`Chỗ trống ${i + 1}`}
                  disabled={disabled}
                  value={arr[i] ?? ''}
                  onChange={(e) => {
                    const next = Array.from({ length: q.blanks }, (_, j) => (j === i ? e.target.value : (arr[j] ?? '')));
                    onChange(next);
                  }}
                  className="mx-1 inline-block h-8 w-36 max-w-full rounded-xs border-b-2 border-sky-600 bg-sky-100/60 px-2 text-center text-[14.5px] focus:outline-none focus:ring-2 focus:ring-sky-600/30"
                  placeholder={`(${i + 1})`}
                />
              )}
            </span>
          ))}
        </p>
      );
    }
    case 'SHORT_ANSWER':
      return (
        <input
          disabled={disabled}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Nhập câu trả lời ngắn…"
          maxLength={500}
          className="h-11 w-full rounded-sm border border-ivory-300 bg-white px-3 text-[15px] focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 sm:max-w-md"
        />
      );
    case 'ESSAY':
      return (
        <textarea
          disabled={disabled}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Viết bài làm của em…"
          maxLength={10000}
          rows={6}
          className="w-full rounded-sm border border-ivory-300 bg-white px-3 py-2 text-[15px] leading-6 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
        />
      );
  }
}

function Mark({ ok }: { ok: boolean | null }) {
  if (ok === null) return null;
  return ok ? <Check aria-label="Đúng" className="size-4 shrink-0 text-positive" /> : <X aria-label="Sai" className="size-4 shrink-0 text-critical" />;
}

/** Xem lại bài làm: câu hỏi đầy đủ (có đáp án) + câu trả lời + điểm. */
export function AnswerReview({ q, answer, grade, showKey = true }: { q: AssessmentQuestion; answer: QuestionAnswer | undefined; grade?: (QuestionGrade & { manual?: number | null }) | undefined; showKey?: boolean }) {
  switch (q.type) {
    case 'SINGLE_CHOICE':
    case 'MULTIPLE_CHOICE': {
      const picked = q.type === 'MULTIPLE_CHOICE' ? (Array.isArray(answer) ? (answer as number[]) : []) : typeof answer === 'number' ? [answer] : [];
      const right = q.type === 'MULTIPLE_CHOICE' ? q.answers : [q.answer];
      return (
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {q.options.map((o, i) => {
            const mine = picked.includes(i);
            const ok = right.includes(i);
            return (
              <li
                key={i}
                className={cn(
                  'flex items-start gap-2 rounded-xs border px-3 py-2 text-[14px]',
                  showKey && ok ? 'border-positive/40 bg-positive-soft' : mine ? 'border-critical/40 bg-critical-soft' : 'border-ivory-300 bg-white',
                )}
              >
                <b className="shrink-0">{L(i)}.</b>
                <span className="min-w-0 flex-1">
                  {o && <span className="block whitespace-pre-wrap break-words">{o}</span>}
                  {q.optionImages?.[i] && <QImg id={q.optionImages[i]!} className="mt-1 max-h-32 w-auto" alt={`Hình phương án ${L(i)}`} />}
                </span>
                {mine && <span className="shrink-0 text-[11px] font-semibold uppercase text-muted">Em chọn</span>}
                {mine && <Mark ok={ok} />}
              </li>
            );
          })}
        </ul>
      );
    }
    case 'TRUE_FALSE': {
      const arr = Array.isArray(answer) ? (answer as (boolean | null)[]) : [];
      return (
        <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white text-[14px]">
          {q.statements.map((s, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1 break-words">
                <b>{String.fromCharCode(97 + i)})</b> {s.text}
              </span>
              <span className="text-[12.5px] text-muted">Em chọn: {arr[i] === true ? 'Đúng' : arr[i] === false ? 'Sai' : '—'}</span>
              {showKey && <span className="text-[12.5px] font-semibold text-positive">Đáp án: {s.answer ? 'Đúng' : 'Sai'}</span>}
              <Mark ok={arr[i] === s.answer} />
            </li>
          ))}
        </ul>
      );
    }
    case 'FILL_BLANK': {
      const { parts, answers } = parseBlanks(q.text);
      const arr = Array.isArray(answer) ? (answer as string[]) : [];
      return (
        <p className="rounded-sm border border-ivory-300 bg-white px-3 py-2 text-[14.5px] leading-8">
          {parts.map((p, i) => (
            <span key={i}>
              {p}
              {i < answers.length && (
                <span className="mx-0.5 inline-flex items-center gap-1 rounded-xs bg-ivory-100 px-1.5">
                  <u className={cn(arr[i] ? '' : 'text-subtle')}>{arr[i] || '(trống)'}</u>
                  {showKey && <span className="text-[12px] text-positive">→ {answers[i].join(' / ')}</span>}
                </span>
              )}
            </span>
          ))}
        </p>
      );
    }
    case 'SHORT_ANSWER':
      return (
        <div className="space-y-1 text-[14px]">
          <p className="rounded-xs border border-ivory-300 bg-white px-3 py-2">{typeof answer === 'string' && answer ? answer : <span className="text-subtle">(bỏ trống)</span>}</p>
          {showKey && <p className="text-[12.5px] text-positive">Đáp án chấp nhận: {q.accepted.join(' / ')}</p>}
        </div>
      );
    case 'ESSAY':
      return (
        <div className="space-y-1">
          <p className="whitespace-pre-wrap break-words rounded-xs border border-ivory-300 bg-white px-3 py-2 text-[14.5px] leading-6">
            {typeof answer === 'string' && answer ? answer : <span className="text-subtle">(bỏ trống)</span>}
          </p>
          {grade && grade.manual === null && grade.auto === null && <p className="text-[12.5px] text-warning">Câu tự luận đang chờ thầy cô chấm.</p>}
        </div>
      );
  }
}

/** Điểm của một câu (đã chấm tay ưu tiên). */
export function questionScore(g: (QuestionGrade & { manual?: number | null }) | undefined): number | null {
  if (!g) return null;
  return g.manual ?? g.auto;
}

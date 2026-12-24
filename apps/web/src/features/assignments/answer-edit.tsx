'use client';

import { parseBlanks, type AnswerSheet, type AssessmentQuestion } from '@teacheros/shared';
import { Input } from '@/components/ui/field';
import { cn } from '@/lib/cn';

const chip = (on: boolean) => cn('grid size-8 place-items-center rounded-full border text-[13px] font-semibold', on ? 'border-navy-900 bg-navy-900 text-white' : 'border-ivory-300 bg-white text-muted hover:border-navy-300');

/** Sửa câu trả lời của một câu khi máy đọc sai hoặc học sinh ghi không rõ. */
export function AnswerEdit({ q, value, onChange }: { q: AssessmentQuestion; value: AnswerSheet[string]; onChange: (v: AnswerSheet[string]) => void }) {
  if (q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') {
    const picked = Array.isArray(value) ? (value as number[]) : typeof value === 'number' ? [value] : [];
    return (
      <div className="flex flex-wrap gap-1">
        {q.options.map((_, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={picked.includes(i)}
            className={chip(picked.includes(i))}
            onClick={() => onChange(q.type === 'SINGLE_CHOICE' ? (picked.includes(i) ? null : i) : picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i].sort())}
          >
            {String.fromCharCode(65 + i)}
          </button>
        ))}
      </div>
    );
  }
  if (q.type === 'TRUE_FALSE') {
    const arr = (Array.isArray(value) ? value : q.statements.map(() => null)) as (boolean | null)[];
    return (
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {q.statements.map((_, i) => (
          <span key={i} className="inline-flex items-center gap-1 text-[13px]">
            {String.fromCharCode(97 + i)})
            {[true, false].map((v) => (
              <button key={String(v)} type="button" aria-pressed={arr[i] === v} aria-label={v ? 'Đúng' : 'Sai'} className={chip(arr[i] === v)} onClick={() => onChange(q.statements.map((__, k) => (k === i ? (arr[i] === v ? null : v) : (arr[k] ?? null))))}>
                {v ? 'Đ' : 'S'}
              </button>
            ))}
          </span>
        ))}
      </div>
    );
  }
  if (q.type === 'FILL_BLANK') {
    const n = parseBlanks(q.text).answers.length;
    const arr = Array.from({ length: n }, (_, i) => (Array.isArray(value) && typeof value[i] === 'string' ? (value[i] as string) : ''));
    return (
      <div className="grid gap-1.5 sm:grid-cols-2">
        {arr.map((s, i) => (
          <Input key={i} aria-label={`Chỗ trống ${i + 1}`} placeholder={`Chỗ trống ${i + 1}`} className="!h-9" value={s} maxLength={200} onChange={(e) => onChange(arr.map((x, k) => (k === i ? e.target.value : x)))} />
        ))}
      </div>
    );
  }
  return <Input aria-label="Đáp án" className="!h-9 max-w-60" value={typeof value === 'string' ? value : ''} maxLength={200} onChange={(e) => onChange(e.target.value)} />;
}

'use client';

/**
 * Đổi vị trí khung chú thích cho nhiều câu cùng lúc: chọn tất cả / theo phần / từng câu có khung,
 * rồi đưa khung lên trên câu, vào giữa câu hỏi và phần trả lời, hoặc xuống dưới câu. Dùng ở trình soạn đề và trang xem thử / in đề.
 */
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, FoldVertical, StickyNote } from 'lucide-react';
import { noteParts, noteStarts, type AssessmentQuestion } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export type NotePos = 'above' | 'middle' | 'below';

/** Vị trí khung chú thích riêng của câu (không ghi = trên câu). */
export const notePosOf = (q: { notePos?: 'middle' | 'below' }): NotePos => q.notePos ?? 'above';

const POS: Record<NotePos, { short: string; title: string; Icon: typeof ArrowUp }> = {
  above: { short: 'Trên câu', title: 'In khung ngay phía trên câu', Icon: ArrowUp },
  middle: { short: 'Giữa', title: 'In khung giữa lời câu hỏi và phần trả lời (phương án, dòng chấm…)', Icon: FoldVertical },
  below: { short: 'Dưới câu', title: 'In khung ngay phía dưới câu', Icon: ArrowDown },
};

/** Đặt vị trí khung chú thích riêng của câu cho các câu `ids` (khung của phần luôn ở trên; câu không có khung giữ nguyên). */
export function withNotePos<T extends AssessmentQuestion>(qs: T[], ids: Set<string>, pos: NotePos): T[] {
  return qs.map((q) => {
    if (!ids.has(q.id) || q.note === undefined || notePosOf(q) === pos) return q;
    const next = { ...q };
    if (pos === 'above') delete next.notePos;
    else next.notePos = pos;
    return next;
  });
}

/** Ba nút "Trên câu / Giữa / Dưới câu" cho một câu. */
export function NotePosToggle({ pos, onChange, size = 'sm' }: { pos: NotePos; onChange: (p: NotePos) => void; size?: 'sm' | 'xs' }) {
  return (
    <span className={cn('inline-flex overflow-hidden rounded-xs border border-amber-600/40 bg-white', size === 'xs' ? 'text-[11.5px]' : 'text-[12px]')} role="group" aria-label="Vị trí khung chú thích">
      {(['above', 'middle', 'below'] as const).map((p) => {
        const on = pos === p;
        const { short, title, Icon } = POS[p];
        return (
          <button
            key={p}
            type="button"
            aria-pressed={on}
            title={title}
            className={cn('flex items-center gap-1 px-2 py-0.5 transition-colors', on ? 'bg-amber-600 font-medium text-white' : 'text-navy-800 hover:bg-amber-100')}
            onClick={() => !on && onChange(p)}
          >
            <Icon aria-hidden className="size-3.5" />
            {short}
          </button>
        );
      })}
    </span>
  );
}

/**
 * Khung "Vị trí khung chú thích" (gập / mở). `label(q, i)` = tên câu như đang hiển thị (vd "Câu 3").
 * `onApply` trả về false nếu lưu lỗi (giữ nguyên lựa chọn).
 */
export function NotePosPanel({
  questions,
  label,
  onApply,
  busy,
  defaultOpen = false,
  className,
}: {
  questions: AssessmentQuestion[];
  label?: (q: AssessmentQuestion, index: number) => string;
  onApply: (ids: Set<string>, pos: NotePos) => void | boolean | Promise<boolean | void>;
  busy?: boolean;
  defaultOpen?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [sel, setSel] = useState<Set<string>>(() => new Set());
  // Chỉ khung chú thích riêng của câu; khung chú thích của phần luôn ở trên câu, không đổi ở đây
  const { items, sectionNotes } = useMemo(() => {
    const starts = noteStarts(questions);
    const parts = questions.map((q) => noteParts(q, starts.has(q.id)));
    return {
      items: questions.map((q, i) => ({ q, i })).filter(({ i }) => parts[i].question.length > 0),
      sectionNotes: parts.filter((p) => p.section.length > 0).length,
    };
  }, [questions]);
  // Nhóm theo phần (các câu liền nhau cùng tên phần) để chọn nhanh cả phần
  const sections = useMemo(() => {
    const out: { name: string; ids: string[] }[] = [];
    items.forEach(({ q }) => {
      const name = q.section?.trim() ?? '';
      const last = out[out.length - 1];
      if (last && last.name === name) last.ids.push(q.id);
      else out.push({ name, ids: [q.id] });
    });
    return out.length > 1 && out.some((s) => s.name) ? out : [];
  }, [items]);

  if (!items.length) return null;
  const count = (p: NotePos) => items.filter(({ q }) => notePosOf(q) === p).length;
  const allIds = items.map(({ q }) => q.id);
  const live = new Set(allIds.filter((id) => sel.has(id)));
  const allOn = (ids: string[]) => ids.length > 0 && ids.every((id) => live.has(id));
  const toggleMany = (ids: string[]) => {
    const next = new Set(live);
    if (allOn(ids)) ids.forEach((id) => next.delete(id));
    else ids.forEach((id) => next.add(id));
    setSel(next);
  };
  const name = (q: AssessmentQuestion, i: number) => label?.(q, i) ?? `Câu ${i + 1}`;
  const apply = async (pos: NotePos) => {
    const r = await onApply(live, pos);
    if (r !== false) setSel(new Set());
  };
  const chip = (on: boolean) =>
    cn('h-7 max-w-[220px] truncate rounded-full border px-2.5 text-[12px] font-semibold transition-colors', on ? 'border-amber-600 bg-amber-600 text-white' : 'border-ivory-300 bg-white text-navy-800 hover:border-amber-600/60');

  return (
    <section aria-label="Vị trí khung chú thích" className={cn('rounded-sm border border-amber-600/35 bg-amber-100/40', className)}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full flex-wrap items-center gap-x-2 gap-y-0.5 px-3 py-2 text-left">
        <StickyNote aria-hidden className="size-4 shrink-0 text-amber-600" />
        <span className="text-[13.5px] font-semibold text-navy-900">Vị trí khung chú thích</span>
        <span className="text-[12.5px] text-muted">
          {items.length} câu có chú thích câu · {count('above')} trên câu · {count('middle')} ở giữa · {count('below')} dưới câu
        </span>
        <ChevronDown aria-hidden className={cn('ml-auto size-4 text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="border-t border-amber-600/25 px-3 pb-3 pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[12.5px] font-medium text-navy-800">Chọn:</span>
            <button type="button" aria-pressed={allOn(allIds)} onClick={() => toggleMany(allIds)} className={chip(allOn(allIds))}>
              Tất cả chú thích câu ({allIds.length})
            </button>
            {sections.map((s, k) => (
              <button key={k} type="button" aria-pressed={allOn(s.ids)} title={`${s.name || 'Phần chung'} (${s.ids.length} câu)`} onClick={() => toggleMany(s.ids)} className={chip(allOn(s.ids))}>
                {s.name || 'Phần chung'} ({s.ids.length})
              </button>
            ))}
            {live.size > 0 && (
              <button type="button" onClick={() => setSel(new Set())} className="h-7 rounded-full px-2 text-[12px] text-critical hover:bg-coral-100">
                Bỏ chọn
              </button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Chọn từng câu">
            {items.map(({ q, i }) => {
              const on = live.has(q.id);
              return (
                <button
                  key={q.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  title={`${name(q, i)}: khung đang ở ${POS[notePosOf(q)].short.toLowerCase()}`}
                  onClick={() => toggleMany([q.id])}
                  className={cn(
                    'inline-flex h-7 items-center gap-1 rounded-xs border px-2 text-[12px] font-medium tabular transition-colors',
                    on ? 'border-navy-700 bg-navy-700 text-white' : 'border-ivory-300 bg-white text-navy-800 hover:border-navy-300',
                  )}
                >
                  {on ? '✓' : ''} {name(q, i)}
                  {(() => {
                    const I = POS[notePosOf(q)].Icon;
                    return <I aria-hidden className="size-3.5 opacity-70" />;
                  })()}
                </button>
              );
            })}
          </div>
          {sectionNotes > 0 && (
            <p className="mt-2 text-[12px] text-subtle">
              {sectionNotes} khung chú thích của phần (khung đầu ở câu mở đầu phần) luôn nằm trên câu — chỉ khung chú thích riêng của câu được đổi vị trí.
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="text-[12.5px] text-navy-800" aria-live="polite">
              Đã chọn <b>{live.size}</b>/{items.length} câu
            </span>
            <Button size="sm" variant="secondary" className="h-8" disabled={!live.size || busy} onClick={() => void apply('above')}>
              <ArrowUp aria-hidden className="size-4 text-amber-600" /> Đưa lên trên câu
            </Button>
            <Button size="sm" variant="secondary" className="h-8" disabled={!live.size || busy} onClick={() => void apply('middle')}>
              <FoldVertical aria-hidden className="size-4 text-amber-600" /> Giữa câu hỏi và trả lời
            </Button>
            <Button size="sm" variant="secondary" className="h-8" disabled={!live.size || busy} onClick={() => void apply('below')}>
              <ArrowDown aria-hidden className="size-4 text-amber-600" /> Đưa xuống dưới câu
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

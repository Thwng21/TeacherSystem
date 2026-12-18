'use client';

import { useState, useSyncExternalStore } from 'react';
import { Bot, Check, ChevronDown, Copy, MessageSquareText } from 'lucide-react';
import { noteOptions, type NoteOptions } from '@teacheros/shared';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { copyText } from '@/lib/copy';
import { cn } from '@/lib/cn';

/** Chép prompt và báo cho thầy cô bước tiếp theo. */
export async function copyPrompt(text: string) {
  if (await copyText(text)) toast.success('Đã chép prompt', { description: 'Dán vào ChatGPT / Gemini / Claude, sửa dòng “Chủ đề”, rồi chép kết quả AI vào “Nhập từ Word / dán đề”.' });
  else toast.error('Trình duyệt chặn sao chép — bấm “Xem prompt” rồi tự chọn và chép');
}

// Lựa chọn "chèn khung chú thích" nhớ chung cho mọi nút prompt (lưu trên máy)
const NOTES_KEY = 'teacheros.promptNotes';
const NO_NOTES: NoteOptions = {};
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: NoteOptions } = { raw: null, value: NO_NOTES };
/** Đọc lựa chọn (giữ cùng một đối tượng khi chưa đổi — yêu cầu của useSyncExternalStore). */
function readNotes(): NoteOptions {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(NOTES_KEY);
  } catch {
    /* không có localStorage */
  }
  if (raw === cache.raw) return cache.value;
  let value: NoteOptions = NO_NOTES;
  if (raw === 'section' || raw === 'question' || raw === 'both') value = noteOptions(raw); // cách lưu cũ
  else if (raw)
    try {
      const o = JSON.parse(raw) as NoteOptions;
      value = { section: !!o.section, question: !!o.question, sectionWhat: String(o.sectionWhat ?? '').slice(0, 160), questionWhat: String(o.questionWhat ?? '').slice(0, 160) };
    } catch {
      value = NO_NOTES;
    }
  cache = { raw, value };
  return value;
}
function writeNotes(n: NoteOptions) {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(n));
  } catch {
    cache = { raw: '\u0000', value: n }; // chế độ riêng tư: chỉ nhớ trong phiên
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export function useNotesPref(): [NoteOptions, (n: NoteOptions) => void] {
  return [useSyncExternalStore(subscribe, readNotes, () => NO_NOTES), writeNotes];
}

type Kind = 'section' | 'question';
const KIND: Record<Kind, { label: string; hint: string; what: 'sectionWhat' | 'questionWhat'; placeholder: string }> = {
  section: {
    label: 'Mỗi phần',
    hint: 'Đầu mỗi phần AI viết một khung [Chú thích] dùng chung cho cả phần (vd cấu trúc ngữ pháp + ví dụ) — in thành khung viền trên câu đầu của phần.',
    what: 'sectionWhat',
    placeholder: 'Nội dung khung phần, vd: cấu trúc ngữ pháp + ví dụ',
  },
  question: {
    label: 'Mỗi câu',
    hint: 'Trên từng câu AI viết một khung [Chú thích] riêng (vd từ vựng của câu) — không lộ đáp án.',
    what: 'questionWhat',
    placeholder: 'Nội dung khung câu, vd: từ vựng mới (chữ Hán – pinyin – nghĩa)',
  },
};

/**
 * Chọn khung chú thích AI cần chèn: "Mỗi phần" và "Mỗi câu" bật / tắt độc lập (chọn cả hai được),
 * mỗi loại ghi thêm nội dung mong muốn.
 */
export function NotesPicker({ className, compact, labels, hints }: { className?: string; compact?: boolean; labels?: Partial<Record<Kind, string>>; hints?: Partial<Record<Kind, string>> }) {
  const [notes, setNotes] = useNotesPref();
  const on = (k: Kind) => !!notes[k];
  const summary =
    notes.section && notes.question
      ? 'Cả hai: câu đầu mỗi phần có hai khung riêng — khung của phần rồi khung của câu.'
      : notes.section
        ? (hints?.section ?? KIND.section.hint)
        : notes.question
          ? (hints?.question ?? KIND.question.hint)
          : `Không chèn khung chú thích — bật “${labels?.section ?? KIND.section.label}”, “${labels?.question ?? KIND.question.label}” hoặc cả hai.`;
  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Chèn khung chú thích">
        <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-navy-800">
          <MessageSquareText aria-hidden className="size-3.5 text-grape-600" /> Chèn khung chú thích:
        </span>
        {(['section', 'question'] as Kind[]).map((k) => (
          <button
            key={k}
            type="button"
            role="checkbox"
            aria-checked={on(k)}
            title={hints?.[k] ?? KIND[k].hint}
            onClick={() => setNotes({ ...notes, [k]: !on(k) })}
            className={cn(
              'inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[12px] font-semibold transition-colors',
              on(k) ? 'border-grape-600 bg-grape-600 text-white' : 'border-grape-600/30 bg-white text-grape-600 hover:bg-grape-100',
            )}
          >
            <span aria-hidden className={cn('grid size-3.5 place-items-center rounded-[3px] border', on(k) ? 'border-white bg-white text-grape-600' : 'border-grape-600/50')}>
              {on(k) && <Check className="size-3" strokeWidth={3} />}
            </span>
            {labels?.[k] ?? KIND[k].label}
          </button>
        ))}
      </div>
      {(['section', 'question'] as Kind[])
        .filter(on)
        .map((k) => (
          <label key={k} className="mt-1.5 flex items-center gap-2">
            <span className="shrink-0 whitespace-nowrap text-[12px] font-medium text-grape-600">Khung {(labels?.[k] ?? KIND[k].label).toLowerCase()}:</span>
            <Input
              aria-label={`Nội dung khung chú thích ${(labels?.[k] ?? KIND[k].label).toLowerCase()}`}
              value={notes[KIND[k].what] ?? ''}
              maxLength={160}
              placeholder={`${KIND[k].placeholder} (để trống: AI tự chọn)`}
              onChange={(e) => setNotes({ ...notes, [KIND[k].what]: e.target.value })}
              className="h-8 min-w-0 flex-1 text-[12.5px]"
            />
          </label>
        ))}
      {!compact && <p className="mt-1 text-[11.5px] leading-4 text-muted">{summary}</p>}
    </div>
  );
}

/** Nút nhỏ "Prompt AI" (dùng trên thẻ mẫu đề). `build(notes)` nhận lựa chọn khung chú thích đang nhớ. */
export function CopyPromptButton({ build, className, label = 'Prompt AI' }: { build: (notes: NoteOptions) => string; className?: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      title="Chép prompt mô tả đúng cấu trúc mẫu đề này — dán vào ChatGPT / Gemini / Claude để AI soạn đề đúng chuẩn"
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        await copyPrompt(build(readNotes()));
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-full border border-grape-600/30 bg-white px-2.5 text-[12.5px] font-semibold text-grape-600 shadow-sm transition-colors hover:bg-grape-100',
        className,
      )}
    >
      {done ? <Check aria-hidden className="size-3.5" /> : <Bot aria-hidden className="size-3.5" />} {done ? 'Đã chép' : label}
    </button>
  );
}

/**
 * Khung "Soạn đề bằng AI": ô chủ đề (đưa vào prompt), nút chép, xem trước prompt và 3 bước dùng.
 * `build(topic, notes)` sinh prompt theo chủ đề đang nhập và lựa chọn khung chú thích.
 */
export function AiPromptPanel({ build, title = 'Soạn đề bằng AI', note, className }: { build: (topic: string, notes: NoteOptions) => string; title?: string; note?: string; className?: string }) {
  const [topic, setTopic] = useState('');
  const [open, setOpen] = useState(false);
  const [notes] = useNotesPref();
  const text = build(topic, notes);
  return (
    <section className={cn('rounded-sm border border-grape-600/25 bg-grape-100/40 p-4', className)}>
      <div className="flex items-center gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-grape-600 text-white">
          <Bot aria-hidden className="size-4" />
        </span>
        <h3 className="min-w-0 font-serif text-[15.5px] font-semibold text-navy-900">{title}</h3>
      </div>
      <ol className="mt-2.5 list-decimal space-y-0.5 pl-5 text-[12.5px] leading-5 text-ink">
        <li>Ghi chủ đề / phạm vi kiến thức rồi bấm <b>Chép prompt</b>.</li>
        <li>Dán vào ChatGPT, Gemini hoặc Claude — AI soạn đề đúng cấu trúc, đúng định dạng.</li>
        <li>
          Chép kết quả của AI, vào trang soạn câu hỏi bấm <b>Nhập từ Word / dán đề</b>: câu tự vào đúng phần.
        </li>
      </ol>
      {note && <p className="mt-2 text-[12px] text-muted">{note}</p>}
      <label className="mt-3 block text-[12.5px] font-medium text-navy-800">
        Chủ đề / phạm vi kiến thức
        <Input value={topic} maxLength={300} onChange={(e) => setTopic(e.target.value)} placeholder="Vd: Chương 1 – Ứng dụng đạo hàm; hoặc: chủ đề Environment, trình độ B1" className="mt-1 h-9 text-[13px]" />
      </label>
      <NotesPicker className="mt-3" />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => copyPrompt(text)}>
          <Copy aria-hidden className="size-4" /> Chép prompt cho AI
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(!open)} aria-expanded={open}>
          <ChevronDown aria-hidden className={cn('size-4 transition-transform', open && 'rotate-180')} /> {open ? 'Ẩn prompt' : 'Xem prompt'}
        </Button>
      </div>
      {open && <pre className="mt-3 max-h-[46vh] overflow-auto whitespace-pre-wrap break-words rounded-xs border border-ivory-300 bg-white p-3 font-mono text-[11.5px] leading-5 text-ink">{text}</pre>}
    </section>
  );
}

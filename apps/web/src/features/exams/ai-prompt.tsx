'use client';

import { useState, useSyncExternalStore } from 'react';
import { Bot, Check, ChevronDown, Copy, MessageSquareText } from 'lucide-react';
import { PROMPT_NOTES, PROMPT_NOTES_LABELS, type PromptNotes } from '@teacheros/shared';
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
const listeners = new Set<() => void>();
function readNotes(): PromptNotes {
  try {
    const v = localStorage.getItem(NOTES_KEY);
    return (PROMPT_NOTES as readonly string[]).includes(v ?? '') ? (v as PromptNotes) : 'none';
  } catch {
    return 'none';
  }
}
function writeNotes(n: PromptNotes) {
  try {
    localStorage.setItem(NOTES_KEY, n);
  } catch {
    /* chế độ riêng tư: chỉ nhớ trong phiên */
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export function useNotesPref(): [PromptNotes, (n: PromptNotes) => void] {
  return [useSyncExternalStore(subscribe, readNotes, () => 'none' as PromptNotes), writeNotes];
}

const NOTES_HINT: Record<PromptNotes, string> = {
  none: 'AI chỉ soạn câu hỏi, không có khung chú thích.',
  section: 'Đầu mỗi phần AI viết một khung [Chú thích] (kiến thức, công thức, ví dụ mẫu) — dán vào là thành khung viền phía trên câu đầu của phần.',
  question: 'Trước mỗi câu AI viết một khung [Chú thích] ngắn (gợi ý / lưu ý riêng cho câu, không lộ đáp án) — dán vào là thành khung phía trên từng câu.',
};

/** Chọn có yêu cầu AI chèn khung chú thích hay không: không / mỗi phần / mỗi câu. */
export function NotesPicker({ className, compact, labels, hints }: { className?: string; compact?: boolean; labels?: Partial<Record<PromptNotes, string>>; hints?: Partial<Record<PromptNotes, string>> }) {
  const [notes, setNotes] = useNotesPref();
  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Chèn khung chú thích">
        <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-navy-800">
          <MessageSquareText aria-hidden className="size-3.5 text-grape-600" /> Chèn khung chú thích:
        </span>
        {PROMPT_NOTES.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={notes === n}
            title={hints?.[n] ?? NOTES_HINT[n]}
            onClick={() => setNotes(n)}
            className={cn(
              'h-7 rounded-full border px-2.5 text-[12px] font-semibold transition-colors',
              notes === n ? 'border-grape-600 bg-grape-600 text-white' : 'border-grape-600/30 bg-white text-grape-600 hover:bg-grape-100',
            )}
          >
            {labels?.[n] ?? PROMPT_NOTES_LABELS[n]}
          </button>
        ))}
      </div>
      {!compact && <p className="mt-1 text-[11.5px] leading-4 text-muted">{hints?.[notes] ?? NOTES_HINT[notes]}</p>}
    </div>
  );
}

/** Nút nhỏ "Prompt AI" (dùng trên thẻ mẫu đề). uild(notes) nhận lựa chọn khung chú thích đang nhớ. */
export function CopyPromptButton({ build, className, label = 'Prompt AI' }: { build: (notes: PromptNotes) => string; className?: string; label?: string }) {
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
export function AiPromptPanel({ build, title = 'Soạn đề bằng AI', note, className }: { build: (topic: string, notes: PromptNotes) => string; title?: string; note?: string; className?: string }) {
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

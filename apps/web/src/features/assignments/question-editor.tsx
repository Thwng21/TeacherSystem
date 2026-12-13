'use client';

import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowDown, ArrowUp, Copy, Eye, FileUp, GripVertical, Lightbulb, Plus, Redo2, Save, Scale, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  ASSESSMENT_IMPORT_EXAMPLES,
  examParts,
  PART_NAMES,
  parseAssessmentText,
  QUESTION_TYPE_INFO,
  QUESTION_TYPES,
  toPublicQuestions,
  totalRawPoints,
  validateQuestions,
  type AssessmentImportResult,
  type AssessmentQuestion,
  type AssessmentQuestionType,
} from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/field';
import { SectionRule } from '@/components/ui/page';
import { EmptyState } from '@/components/ui/states';
import { useImportAssessmentFile } from '@/features/games/api';
import { cn } from '@/lib/cn';
import { PointsDialog } from './points-dialog';
import { OptionImageButton, QuestionImageField, QuestionPrompt, usePasteImage, useUploadQuestionImage } from './question-image';
import { AnswerInput, QuestionHead } from './question-view';
import { errMsg, fmtScore } from './shared-ui';

const newId = () => `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const L = (i: number) => String.fromCharCode(65 + i);

export function blankQuestion(type: AssessmentQuestionType): AssessmentQuestion {
  const base = { id: newId(), prompt: '', points: 1 };
  switch (type) {
    case 'SINGLE_CHOICE':
      return { ...base, type, options: ['', '', '', ''], answer: 0 };
    case 'MULTIPLE_CHOICE':
      return { ...base, type, options: ['', '', '', ''], answers: [] };
    case 'TRUE_FALSE':
      return { ...base, type, statements: [0, 1, 2, 3].map(() => ({ text: '', answer: true })) };
    case 'FILL_BLANK':
      return { ...base, type, prompt: 'Điền vào chỗ trống:', text: '' };
    case 'SHORT_ANSWER':
      return { ...base, type, accepted: [''] };
    case 'ESSAY':
      return { ...base, type, points: 2, guide: '' };
  }
}

/** Màu từng dạng câu trong bảng ví dụ. */
const TYPE_TINT: Record<AssessmentQuestionType, string> = {
  SINGLE_CHOICE: 'bg-sky-100 text-sky-700 border-sky-600/30',
  MULTIPLE_CHOICE: 'bg-grape-100 text-grape-600 border-grape-600/30',
  TRUE_FALSE: 'bg-leaf-100 text-leaf-600 border-leaf-600/30',
  SHORT_ANSWER: 'bg-amber-100 text-amber-600 border-amber-600/30',
  FILL_BLANK: 'bg-teal-100 text-teal-600 border-teal-600/30',
  ESSAY: 'bg-coral-100 text-coral-600 border-coral-600/30',
};

/** Ví dụ cách nhập từng dạng câu — chèn thẳng vào ô dán để thử. */
function ImportExamples({ onInsert }: { onInsert: (text: string) => void }) {
  return (
    <div className="rounded-sm border border-sun-500/40 bg-sun-100/50 p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <p className="w-full min-w-0 text-[13px] text-ink sm:w-auto sm:flex-1">
          Mỗi câu bắt đầu bằng <b>“Câu 1.”</b>. Dạng câu được nhận ra tự động; muốn chắc chắn thì thêm nhãn như <code className="rounded-xs bg-white px-1">[Tự luận]</code>, <code className="rounded-xs bg-white px-1">[Trả lời ngắn]</code>, hoặc đặt dưới tiêu đề phần
          (“PHẦN III. TỰ LUẬN”). Điểm từng câu: <code className="rounded-xs bg-white px-1">Câu 5 (1,5 điểm).</code>
        </p>
        <Button size="sm" variant="secondary" onClick={() => onInsert(ASSESSMENT_IMPORT_EXAMPLES.map((e) => e.text).join('\n\n'))}>
          <Plus aria-hidden className="size-4" /> Chèn cả 6 ví dụ
        </Button>
      </div>
      <ul className="grid max-h-[46vh] gap-2.5 overflow-y-auto pr-1 md:grid-cols-2">
        {ASSESSMENT_IMPORT_EXAMPLES.map((ex) => (
          <li key={ex.type} className={cn('flex min-w-0 flex-col rounded-sm border bg-white', TYPE_TINT[ex.type].split(' ').find((c) => c.startsWith('border-')))}>
            <div className="flex items-center gap-2 border-b border-ivory-200 px-3 py-2">
              <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold', TYPE_TINT[ex.type])}>{ex.title}</span>
              <Button size="sm" variant="ghost" className="ml-auto shrink-0 px-2" onClick={() => onInsert(ex.text)} title="Chèn ví dụ này vào ô dán đề">
                <Plus aria-hidden className="size-3.5" /> Chèn
              </Button>
            </div>
            <p className="px-3 pt-2 text-[12.5px] text-muted">{ex.note}</p>
            <pre className="m-3 mt-2 flex-1 overflow-x-auto whitespace-pre-wrap break-words rounded-xs bg-ivory-50 p-2.5 font-mono text-[12px] leading-5 text-ink">{ex.text}</pre>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ImportDialog({ open, onClose, onImport }: { open: boolean; onClose: () => void; onImport: (qs: AssessmentQuestion[]) => void }) {
  const file = useImportAssessmentFile();
  const [text, setText] = useState('');
  const [showEx, setShowEx] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const accept = (r: AssessmentImportResult) => {
    // Mã câu mới do trình soạn cấp (không trùng câu đã có)
    const qs = r.questions.map((q) => ({ ...q, id: newId() }));
    if (!qs.length) return toast.error(r.warnings[0] ?? 'Không nhận ra câu hỏi nào. Bấm “Xem ví dụ các dạng” để xem cách ghi.');
    onImport(qs);
    const kinds = Object.entries(r.stats.byType)
      .map(([t, n]) => `${n} ${QUESTION_TYPE_INFO[t as AssessmentQuestionType].short.toLowerCase()}`)
      .join(', ');
    toast.success(`Đã thêm ${qs.length} câu: ${kinds}`);
    r.warnings.slice(0, 3).forEach((w) => toast.warning(w));
    setText('');
    onClose();
  };
  const insert = (sample: string) => setText((t) => (t.trim() ? `${t.trimEnd()}\n\n${sample}` : sample));
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title="Nhập câu hỏi từ đề có sẵn"
      description="Nhận đủ 6 dạng: trắc nghiệm một / nhiều đáp án, Đúng – Sai, trả lời ngắn, điền khuyết, tự luận. Đáp án: dòng “Đáp án:”, bảng đáp án cuối đề, hoặc phương án in đậm / gạch chân / tô đỏ trong Word."
    >
      <div className="space-y-5">
        <div className="rounded-sm border border-dashed border-navy-300 bg-white p-4">
          <p className="mb-2 text-[13px] font-medium">Tải file Word (.docx) hoặc văn bản (.txt)</p>
          <input
            ref={ref}
            type="file"
            accept=".docx,.txt,.md"
            className="block w-full text-sm file:mr-3 file:rounded-xs file:border-0 file:bg-navy-900 file:px-3 file:py-2 file:text-ivory-50"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                accept(await file.mutateAsync(f));
              } catch (err) {
                toast.error(errMsg(err, 'Không đọc được file'));
              } finally {
                if (ref.current) ref.current.value = '';
              }
            }}
          />
          {file.isPending && <p className="mt-2 text-[12.5px] text-muted">Đang đọc đề…</p>}
        </div>
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <p className="text-[13px] font-medium">…hoặc dán nội dung đề</p>
            <Button size="sm" variant={showEx ? 'primary' : 'secondary'} className="ml-auto" onClick={() => setShowEx((v) => !v)} aria-expanded={showEx}>
              <Lightbulb aria-hidden className="size-4 text-amber-600" /> {showEx ? 'Ẩn ví dụ' : 'Xem ví dụ các dạng'}
            </Button>
          </div>
          {showEx && (
            <div className="mb-3">
              <ImportExamples onInsert={insert} />
            </div>
          )}
          <Textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Câu 1. Thiết bị nào là thiết bị vào?\nA. Loa\nB. Bàn phím\nC. Máy in\nD. Màn hình\nĐáp án: B\n\nCâu 2. Giá trị 3.14 thuộc kiểu dữ liệu nào?\nĐáp án: float'} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={!text.trim()} onClick={() => accept(parseAssessmentText(text))}>
              Nhận diện câu hỏi
            </Button>
            {text.trim() && (
              <Button size="sm" variant="ghost" onClick={() => setText('')}>
                Xoá nội dung
              </Button>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}

/** Phần tử cuộn gần nhất (khung nội dung của trang, hoặc cả trang). */
function scrollParent(el: HTMLElement | null): HTMLElement {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return (document.scrollingElement as HTMLElement) ?? document.documentElement;
}

function DropLine({ to }: { to: number }) {
  return (
    <li aria-hidden className="relative h-0 list-none">
      <div className="absolute inset-x-0 -top-2.5 flex items-center gap-2">
        <span className="h-1 flex-1 rounded-full bg-sun-500 shadow" />
        <span className="shrink-0 rounded-full bg-sun-500 px-2 py-0.5 text-[12px] font-semibold text-navy-900 shadow">Thả vào vị trí câu {to + 1}</span>
        <span className="h-1 flex-1 rounded-full bg-sun-500 shadow" />
      </div>
    </li>
  );
}

function QuestionCard({
  q,
  index,
  count,
  onChange,
  onMove,
  onMoveTo,
  onDragStart,
  dragging,
  onCopy,
  onRemove,
}: {
  q: AssessmentQuestion;
  index: number;
  count: number;
  onChange: (q: AssessmentQuestion) => void;
  onMove: (d: -1 | 1) => void;
  onMoveTo: (to: number) => void;
  onDragStart: (e: ReactPointerEvent<HTMLElement>) => void;
  dragging: boolean;
  onCopy: () => void;
  onRemove: () => void;
}) {
  const set = (patch: Partial<AssessmentQuestion>) => onChange({ ...q, ...patch } as AssessmentQuestion);
  const upload = useUploadQuestionImage();
  // Giữ bản câu hỏi mới nhất để lúc tải ảnh xong không ghi đè chữ vừa gõ
  const latest = useRef(q);
  useEffect(() => {
    latest.current = q;
  }, [q]);
  const uploadImage = async (f: File) => {
    try {
      const r = await upload.mutateAsync(f);
      onChange({ ...latest.current, image: { id: r.id, width: latest.current.image?.width ?? 60 } } as AssessmentQuestion);
      toast.success('Đã thêm ảnh vào câu hỏi');
    } catch (e) {
      toast.error(errMsg(e, 'Không tải được ảnh'));
    }
  };
  const onPaste = usePasteImage((f) => void uploadImage(f));
  const isChoice = q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE';
  const optImgs = isChoice ? (q.optionImages ?? []) : [];
  return (
    <li
      data-qid={q.id}
      className={cn('rounded-sm border border-ivory-300 bg-white p-4 transition-opacity', dragging && 'border-dashed border-navy-300 opacity-40')}
      onPaste={onPaste}
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onPointerDown={onDragStart}
          aria-label={`Kéo để chuyển câu ${index + 1} đến vị trí khác`}
          title="Giữ và kéo để chuyển câu đến vị trí mong muốn"
          className="-ml-1 grid h-8 w-6 shrink-0 cursor-grab touch-none place-items-center rounded-xs text-subtle hover:bg-ivory-100 hover:text-navy-700 active:cursor-grabbing"
        >
          <GripVertical aria-hidden className="size-4" />
        </button>
        <span className="rounded-xs bg-navy-900 px-2 py-0.5 font-serif text-[14px] font-semibold text-ivory-50">Câu {index + 1}</span>
        <select
          aria-label="Dạng câu hỏi"
          value={q.type}
          onChange={(e) => {
            const next = blankQuestion(e.target.value as AssessmentQuestionType);
            onChange({ ...next, id: q.id, prompt: q.prompt, points: q.points, image: q.image } as AssessmentQuestion);
          }}
          className="h-8 rounded-xs border border-ivory-300 bg-white px-2 text-[13px]"
        >
          {QUESTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {QUESTION_TYPE_INFO[t].name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-[13px] text-muted">
          Điểm
          <input
            type="number"
            min={0.05}
            max={100}
            step={0.05}
            value={q.points}
            onChange={(e) => set({ points: Number(e.target.value) })}
            className="h-8 w-20 rounded-xs border border-ivory-300 px-2 text-right tabular"
          />
        </label>
        <span className="ml-auto flex gap-0.5">
          {count > 2 && (
            <select
              aria-label={`Chuyển câu ${index + 1} đến vị trí`}
              title="Chuyển nhanh đến vị trí câu số…"
              className="h-8 max-w-[92px] rounded-xs border border-ivory-300 bg-white px-1 text-[12.5px] text-muted"
              value={index}
              onChange={(e) => onMoveTo(Number(e.target.value))}
            >
              {Array.from({ length: count }, (_, k) => (
                <option key={k} value={k}>
                  {k === index ? `Vị trí ${k + 1}` : `→ Câu ${k + 1}`}
                </option>
              ))}
            </select>
          )}
          <Button variant="ghost" size="sm" className="px-2" aria-label="Lên" disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUp aria-hidden className="size-4" />
          </Button>
          <Button variant="ghost" size="sm" className="px-2" aria-label="Xuống" disabled={index === count - 1} onClick={() => onMove(1)}>
            <ArrowDown aria-hidden className="size-4" />
          </Button>
          <Button variant="ghost" size="sm" className="px-2" aria-label="Nhân bản câu" onClick={onCopy}>
            <Copy aria-hidden className="size-4" />
          </Button>
          <Button variant="ghost" size="sm" className="px-2 text-critical" aria-label="Xóa câu" onClick={onRemove}>
            <Trash2 aria-hidden className="size-4" />
          </Button>
        </span>
      </div>
      <p className="mb-2 text-[12px] text-subtle">{QUESTION_TYPE_INFO[q.type].hint}</p>

      <Textarea aria-label="Nội dung câu hỏi" rows={2} className="min-h-0" value={q.prompt} placeholder="Nội dung câu hỏi…" onChange={(e) => set({ prompt: e.target.value })} />
      <QuestionImageField value={q.image} onChange={(image) => set({ image })} uploading={upload.isPending} onUpload={(f) => void uploadImage(f)} />

      <div className="mt-3">
        {(q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') && (
          <div className="space-y-2">
            {q.options.map((o, i) => {
              const correct = q.type === 'SINGLE_CHOICE' ? q.answer === i : q.answers.includes(i);
              return (
                <div key={i} className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Đánh dấu ${L(i)} là đáp án đúng`}
                    aria-pressed={correct}
                    onClick={() =>
                      q.type === 'SINGLE_CHOICE'
                        ? set({ answer: i } as Partial<AssessmentQuestion>)
                        : set({ answers: correct ? q.answers.filter((x) => x !== i) : [...q.answers, i].sort() } as Partial<AssessmentQuestion>)
                    }
                    className={cn(
                      'grid size-8 shrink-0 place-items-center text-[13px] font-bold transition-colors',
                      q.type === 'SINGLE_CHOICE' ? 'rounded-full' : 'rounded-xs',
                      correct ? 'bg-leaf-600 text-white' : 'bg-ivory-200 text-muted hover:bg-ivory-300',
                    )}
                  >
                    {L(i)}
                  </button>
                  <Input
                    aria-label={`Phương án ${L(i)}`}
                    className="h-9"
                    value={o}
                    placeholder={optImgs[i] ? '(chỉ dùng ảnh)' : ''}
                    onChange={(e) => set({ options: q.options.map((x, j) => (j === i ? e.target.value : x)) } as Partial<AssessmentQuestion>)}
                  />
                  <OptionImageButton
                    id={optImgs[i]}
                    label={L(i)}
                    onChange={(id) => {
                      const cur = latest.current;
                      if (cur.type !== 'SINGLE_CHOICE' && cur.type !== 'MULTIPLE_CHOICE') return;
                      const next = cur.options.map((_, j) => (j === i ? id : (cur.optionImages?.[j] ?? null)));
                      onChange({ ...cur, optionImages: next.some(Boolean) ? next : undefined } as AssessmentQuestion);
                    }}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    className="px-2"
                    aria-label={`Xóa phương án ${L(i)}`}
                    disabled={q.options.length <= 2}
                    onClick={() => {
                      const options = q.options.filter((_, j) => j !== i);
                      const optionImages = q.optionImages ? q.optionImages.filter((_, j) => j !== i) : undefined;
                      if (q.type === 'SINGLE_CHOICE') set({ options, optionImages, answer: q.answer === i ? 0 : q.answer > i ? q.answer - 1 : q.answer } as Partial<AssessmentQuestion>);
                      else set({ options, optionImages, answers: q.answers.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)) } as Partial<AssessmentQuestion>);
                    }}
                  >
                    <Trash2 aria-hidden className="size-3.5" />
                  </Button>
                </div>
              );
            })}
            {q.options.length < 8 && (
              <Button variant="link" size="sm" onClick={() => set({ options: [...q.options, ''] } as Partial<AssessmentQuestion>)}>
                <Plus aria-hidden className="size-3.5" /> Thêm phương án
              </Button>
            )}
            <p className="text-[12px] text-subtle">Bấm chữ cái để đánh dấu đáp án đúng (màu xanh).</p>
          </div>
        )}

        {q.type === 'TRUE_FALSE' && (
          <div className="space-y-2">
            {q.statements.map((s, i) => (
              <div key={i} className="flex items-center gap-2">
                <b className="w-5 shrink-0 text-[13px]">{String.fromCharCode(97 + i)})</b>
                <Input
                  aria-label={`Ý ${String.fromCharCode(97 + i)}`}
                  className="h-9"
                  value={s.text}
                  onChange={(e) => set({ statements: q.statements.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) } as Partial<AssessmentQuestion>)}
                />
                <button
                  type="button"
                  onClick={() => set({ statements: q.statements.map((x, j) => (j === i ? { ...x, answer: !x.answer } : x)) } as Partial<AssessmentQuestion>)}
                  className={cn('h-9 w-16 shrink-0 rounded-xs text-[13px] font-semibold text-white', s.answer ? 'bg-leaf-600' : 'bg-coral-600')}
                >
                  {s.answer ? 'Đúng' : 'Sai'}
                </button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="px-2"
                  aria-label="Xóa ý"
                  disabled={q.statements.length <= 1}
                  onClick={() => set({ statements: q.statements.filter((_, j) => j !== i) } as Partial<AssessmentQuestion>)}
                >
                  <Trash2 aria-hidden className="size-3.5" />
                </Button>
              </div>
            ))}
            {q.statements.length < 8 && (
              <Button variant="link" size="sm" onClick={() => set({ statements: [...q.statements, { text: '', answer: true }] } as Partial<AssessmentQuestion>)}>
                <Plus aria-hidden className="size-3.5" /> Thêm ý
              </Button>
            )}
          </div>
        )}

        {q.type === 'FILL_BLANK' && (
          <Textarea
            aria-label="Đoạn văn có chỗ trống"
            rows={3}
            value={q.text}
            placeholder="Bộ xử lý trung tâm viết tắt là [CPU]. Bộ nhớ [RAM|bộ nhớ trong] mất dữ liệu khi tắt máy."
            onChange={(e) => set({ text: e.target.value } as Partial<AssessmentQuestion>)}
          />
        )}

        {q.type === 'SHORT_ANSWER' && (
          <div>
            <Input
              aria-label="Đáp án chấp nhận"
              className="h-9"
              value={q.accepted.join(' | ')}
              placeholder="8 | tám"
              onChange={(e) => set({ accepted: e.target.value.split('|').map((x) => x.trim()) } as Partial<AssessmentQuestion>)}
            />
            <p className="mt-1 text-[12px] text-subtle">Nhiều đáp án chấp nhận, ngăn cách bằng dấu |. Không phân biệt hoa thường.</p>
          </div>
        )}

        {q.type === 'ESSAY' && (
          <Textarea
            aria-label="Hướng dẫn chấm"
            rows={2}
            className="min-h-0"
            value={q.guide ?? ''}
            placeholder="Hướng dẫn chấm (chỉ thầy thấy): ý 1 – 0,5đ; ý 2 – 0,5đ…"
            onChange={(e) => set({ guide: e.target.value } as Partial<AssessmentQuestion>)}
          />
        )}
      </div>

      {q.type !== 'ESSAY' && (
        <Input aria-label="Lời giải thích" className="mt-3 h-9 text-[13px]" value={q.explain ?? ''} placeholder="Lời giải thích (hiện khi học sinh xem lại bài) — không bắt buộc" onChange={(e) => set({ explain: e.target.value || undefined })} />
      )}
    </li>
  );
}

export function QuestionEditor({ initial, totalPoints, hasSubmissions, saving, onSave }: { initial: AssessmentQuestion[]; totalPoints: number; hasSubmissions: boolean; saving: boolean; onSave: (qs: AssessmentQuestion[]) => Promise<void> }) {
  const [qs, setQs] = useState<AssessmentQuestion[]>(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [importing, setImporting] = useState(false);
  const [pointing, setPointing] = useState(false);
  const [preview, setPreview] = useState(false);
  const raw = totalRawPoints(qs.filter((q) => q.points > 0));
  const dirty = useMemo(() => JSON.stringify(qs) !== saved, [qs, saved]);

  // ── Lịch sử hoàn tác / làm lại từng bước ──
  const cur = useRef(qs);
  const past = useRef<AssessmentQuestion[][]>([]);
  const future = useRef<AssessmentQuestion[][]>([]);
  const last = useRef<{ key: string; at: number } | null>(null);
  const [, setTick] = useState(0);
  const rerender = () => setTick((t) => t + 1);

  /**
   * Ghi một thay đổi vào lịch sử. Thay đổi liên tiếp cùng `key` (gõ chữ trong cùng một câu)
   * trong vòng 1 giây được gộp thành một bước, để hoàn tác không lùi từng ký tự.
   */
  const commit = (next: AssessmentQuestion[] | ((c: AssessmentQuestion[]) => AssessmentQuestion[]), key?: string) => {
    const prev = cur.current;
    const value = typeof next === 'function' ? next(prev) : next;
    const now = Date.now();
    const merge = key && last.current && last.current.key === key && now - last.current.at < 1000;
    if (!merge) {
      past.current.push(prev);
      if (past.current.length > 200) past.current.shift();
    }
    future.current = [];
    last.current = key ? { key, at: now } : null;
    cur.current = value;
    setQs(value);
    rerender();
  };
  const update = (next: AssessmentQuestion[]) => commit(next);
  const undo = () => {
    const p = past.current.pop();
    if (!p) return;
    future.current.push(cur.current);
    cur.current = p;
    last.current = null;
    setQs(p);
    rerender();
  };
  const redo = () => {
    const f = future.current.pop();
    if (!f) return;
    past.current.push(cur.current);
    cur.current = f;
    last.current = null;
    setQs(f);
    rerender();
  };
  // ── Kéo thả đổi thứ tự câu (chuột và cảm ứng) ──
  const listRef = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ id: string; from: number; to: number } | null>(null);
  /** Chuyển câu `id` đến vị trí `to` (tính trong danh sách sau khi đã nhấc câu đó ra). */
  const moveTo = (id: string, to: number) =>
    commit((c) => {
      const from = c.findIndex((x) => x.id === id);
      if (from < 0 || from === to || to < 0 || to >= c.length) return c;
      const next = c.slice();
      const [it] = next.splice(from, 1);
      next.splice(to, 0, it);
      return next;
    });
  const startDrag = (e: ReactPointerEvent<HTMLElement>, id: string, from: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const scroller = scrollParent(listRef.current);
    let lastY = e.clientY;
    let to = from;
    let raf = 0;
    setDrag({ id, from, to });
    const target = (y: number) => {
      const items = Array.from(listRef.current?.querySelectorAll<HTMLElement>(':scope > li[data-qid]') ?? []);
      let t = 0;
      for (const el of items) {
        if (el.dataset.qid === id) continue;
        const r = el.getBoundingClientRect();
        if (y > r.top + r.height / 2) t += 1;
      }
      return t;
    };
    const tick = () => {
      // Tự cuộn khi kéo gần mép trên/dưới màn hình
      const edge = 90;
      const h = window.innerHeight;
      if (lastY < edge) scroller.scrollBy(0, -Math.ceil((edge - lastY) / 5));
      else if (lastY > h - edge) scroller.scrollBy(0, Math.ceil((lastY - (h - edge)) / 5));
      const t = target(lastY);
      if (t !== to) {
        to = t;
        setDrag({ id, from, to });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const onMove = (ev: PointerEvent) => {
      lastY = ev.clientY;
    };
    const finish = (apply: boolean) => {
      cancelAnimationFrame(raf);
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey);
      setDrag(null);
      if (apply && to !== from) {
        moveTo(id, to);
        toast.success(`Đã chuyển câu ${from + 1} → vị trí ${to + 1}`);
      }
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (ev: globalThis.KeyboardEvent) => ev.key === 'Escape' && finish(false);
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);
  };
  /** Vạch thả: đứng trước câu nào (hoặc cuối danh sách). Không hiện khi vị trí không đổi. */
  const dropBefore = useMemo(() => {
    if (!drag || drag.to === drag.from) return null;
    const others = qs.filter((x) => x.id !== drag.id);
    return others[drag.to]?.id ?? 'END';
  }, [drag, qs]);

  const canUndo = past.current.length > 0;
  const canRedo = future.current.length > 0;
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
      e.preventDefault();
      redo();
    }
  };

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const save = async () => {
    const cleaned = qs.map((q) => (q.type === 'SHORT_ANSWER' ? { ...q, accepted: q.accepted.filter(Boolean) } : q));
    const errors = validateQuestions(cleaned);
    if (errors.length) {
      toast.error(errors[0], { description: errors.length > 1 ? `và ${errors.length - 1} lỗi khác` : undefined });
      return;
    }
    await onSave(cleaned);
    setSaved(JSON.stringify(qs));
  };

  const undoRedo = (
    <span className="inline-flex rounded-sm border border-ivory-300 bg-white" role="group" aria-label="Hoàn tác và làm lại">
      <button
        type="button"
        onClick={undo}
        disabled={!canUndo}
        title="Hoàn tác bước vừa làm (Ctrl+Z)"
        className="inline-flex h-8 items-center gap-1.5 rounded-l-sm px-2.5 text-[13px] hover:bg-ivory-100 disabled:opacity-40"
      >
        <Undo2 aria-hidden className="size-4" /> <span className="hidden sm:inline">Hoàn tác</span>
      </button>
      <button
        type="button"
        onClick={redo}
        disabled={!canRedo}
        title="Làm lại bước vừa hoàn tác (Ctrl+Y)"
        className="inline-flex h-8 items-center gap-1.5 rounded-r-sm border-l border-ivory-300 px-2.5 text-[13px] hover:bg-ivory-100 disabled:opacity-40"
      >
        <Redo2 aria-hidden className="size-4" /> <span className="hidden sm:inline">Làm lại</span>
      </button>
    </span>
  );

  return (
    <div onKeyDown={onKeyDown}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {undoRedo}
        <Button variant="secondary" size="sm" onClick={() => setImporting(true)}>
          <FileUp aria-hidden className="size-4" /> Nhập từ Word / dán đề
        </Button>
        <Button variant="secondary" size="sm" disabled={!qs.length} onClick={() => setPointing(true)}>
          <Scale aria-hidden className="size-4" /> Chia điểm cho đủ {totalPoints}
        </Button>
        <Button variant={preview ? 'primary' : 'secondary'} size="sm" disabled={!qs.length} onClick={() => setPreview(!preview)}>
          <Eye aria-hidden className="size-4" /> {preview ? 'Đang xem như học sinh' : 'Xem như học sinh'}
        </Button>
        <span className="ml-auto text-[13px] text-muted">
          {qs.length} câu · tổng điểm thô <b className="tabular text-ink">{fmtScore(raw)}</b>
          {raw > 0 && raw !== totalPoints && <span className="text-subtle"> → quy về thang {totalPoints}</span>}
        </span>
      </div>
      {qs.length > 0 && (
        <div className="-mt-2 mb-4 flex flex-wrap items-center gap-1.5 text-[12.5px]">
          {examParts(qs).map((p) => (
            <span key={p.key} className="rounded-full bg-ivory-200 px-2.5 py-0.5 text-muted">
              {PART_NAMES[p.key]}: <b className="tabular text-ink">{fmtScore(p.points)}đ</b> · {p.questions.length} câu
            </span>
          ))}
          {Math.abs(raw - totalPoints) > 0.001 && raw > 0 && (
            <button type="button" onClick={() => setPointing(true)} className="rounded-full bg-warning-soft px-2.5 py-0.5 font-medium text-warning hover:underline">
              Tổng {fmtScore(raw)}đ ≠ thang {totalPoints} — bấm để chia lại
            </button>
          )}
        </div>
      )}
      {hasSubmissions && (
        <p className="mb-4 rounded-sm border border-warning/30 bg-warning-soft px-3 py-2 text-[13px] text-warning">
          Đã có học sinh nộp bài. Khi lưu, hệ thống sẽ chấm lại tự động mọi bài đã nộp theo đáp án mới (giữ điểm thầy đã chấm tay).
        </p>
      )}

      {qs.length === 0 ? (
        <EmptyState title="Chưa có câu hỏi" description="Thêm câu hỏi bằng các nút bên dưới, hoặc nhập nhanh từ file Word đề kiểm tra có sẵn." />
      ) : preview ? (
        <ol className="space-y-4">
          {toPublicQuestions(qs).map((pq, i) => (
            <li key={pq.id} className="rounded-sm border border-ivory-300 bg-ivory-50 p-4">
              <QuestionHead index={i} type={pq.type} points={pq.points} />
              <QuestionPrompt q={pq} className="text-[15px]" />
              <AnswerInput q={pq} value={undefined} onChange={() => undefined} />
            </li>
          ))}
        </ol>
      ) : (
        <ol ref={listRef} className="space-y-4">
          {qs.map((q, i) => (
            <Fragment key={q.id}>
              {dropBefore === q.id && <DropLine to={drag!.to} />}
              <QuestionCard
                q={q}
                index={i}
                count={qs.length}
                onChange={(nq) => commit((c) => c.map((x) => (x.id === q.id ? nq : x)), q.id)}
                onMove={(d) => moveTo(q.id, i + d)}
                onMoveTo={(to) => moveTo(q.id, to)}
                onDragStart={(e) => startDrag(e, q.id, i)}
                dragging={drag?.id === q.id}
                onCopy={() => update([...qs.slice(0, i + 1), { ...structuredClone(q), id: newId() }, ...qs.slice(i + 1)])}
                onRemove={() => update(qs.filter((x) => x.id !== q.id))}
              />
            </Fragment>
          ))}
          {dropBefore === 'END' && <DropLine to={drag!.to} />}
        </ol>
      )}

      {!preview && (
        <section className="mt-5">
          <SectionRule title="Thêm câu hỏi" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {QUESTION_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => update([...qs, blankQuestion(t)])}
                className="flex min-h-11 items-center gap-2 rounded-sm border border-dashed border-ivory-300 bg-white px-3 py-2 text-left text-[13px] font-medium hover:border-navy-300 hover:bg-ivory-100"
              >
                <Plus aria-hidden className="size-4 shrink-0 text-sky-600" />
                <span className="min-w-0">{QUESTION_TYPE_INFO[t].short}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className={cn('sticky bottom-0 z-20 -mx-4 mt-6 border-t border-ivory-300 bg-ivory-50/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8', !dirty && 'hidden')}>
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 truncate text-[13px] text-muted">Có thay đổi chưa lưu</p>
          {undoRedo}
          <Button
            variant="ghost"
            size="sm"
            title="Trả về bản đã lưu (vẫn hoàn tác lại được)"
            onClick={() => {
              commit(JSON.parse(saved) as AssessmentQuestion[]);
              toast.message('Đã trả về bản đã lưu — bấm Hoàn tác nếu muốn lấy lại');
            }}
          >
            Bỏ hết thay đổi
          </Button>
          <Button size="sm" loading={saving} onClick={save}>
            <Save aria-hidden className="size-4" /> Lưu câu hỏi
          </Button>
        </div>
      </div>

      <ImportDialog open={importing} onClose={() => setImporting(false)} onImport={(add) => update([...qs, ...add])} />
      <PointsDialog
        open={pointing}
        onClose={() => setPointing(false)}
        questions={qs}
        totalPoints={totalPoints}
        onApply={(next, summary) => {
          update(next);
          toast.success('Đã chia điểm — bấm Lưu câu hỏi để giữ', { description: summary });
        }}
      />
    </div>
  );
}

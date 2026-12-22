'use client';

import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowDown, ArrowUp, Bot, ClipboardPaste, Copy, Eye, FileDown, FileUp, GripVertical, History, Library, Lightbulb, PencilLine, Plus, Redo2, Save, Scale, StickyNote, TextQuote, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  ASSESSMENT_IMPORT_EXAMPLES,
  draftCount,
  examAiPrompt,
  type NoteOptions,
  examGroups,
  fillDrafts,
  isSectioned,
  noteBoxes,
  noteParts,
  noteStarts,
  PART_NAMES,
  parseAssessmentText,
  QUESTION_TYPE_INFO,
  QUESTION_TYPES,
  sectionExample,
  skeletonText,
  toPublicQuestions,
  totalRawPoints,
  validateQuestions,
  type AssessmentImportResult,
  type AssessmentQuestion,
  type AssessmentQuestionType,
  type ExamPromptInfo,
} from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/field';
import { SectionRule } from '@/components/ui/page';
import { EmptyState } from '@/components/ui/states';
import { AiPromptPanel, CopyPromptButton, NotesPicker } from '@/features/exams/ai-prompt';
import { useImportAssessmentFile } from '@/features/games/api';
import { saveBlob } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { textToDocx } from '@/lib/docx-lite';
import { PlanBuilder } from './plan-builder';
import { PointsDialog } from './points-dialog';
import { OptionImageButton, QuestionImageField, QuestionPrompt, usePasteImage, useUploadQuestionImage } from './question-image';
import { AnswerInput, QuestionContext, QuestionHead, QuestionIntro, QuestionNote } from './question-view';
import { NotePosPanel, NotePosToggle, notePosOf, withNotePos } from './note-position';
import { BankPickerDialog, SaveToBankDialog } from '@/features/question-bank/bank-parts';
import { errMsg, fmtScore } from './shared-ui';
import { draftTime, readDraft, useLocalDraft } from '@/lib/local-draft';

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
          (“PHẦN III. TỰ LUẬN”). Điểm từng câu: <code className="rounded-xs bg-white px-1">Câu 5 (1,5 điểm).</code> Khung chú thích: dòng <code className="rounded-xs bg-white px-1">[Chú thích]</code> ngay trên câu, các dòng sau là nội dung khung.
        </p>
        <Button size="sm" variant="secondary" onClick={() => onInsert(ASSESSMENT_IMPORT_EXAMPLES.map((e) => e.text).join('\n\n'))}>
          <Plus aria-hidden className="size-4" /> Chèn cả 6 ví dụ
        </Button>
      </div>
      <PlanBuilder onInsert={onInsert} />
      <p className="mb-1.5 mt-3 text-[12.5px] font-semibold text-navy-800">Ví dụ từng dạng câu</p>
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

/** Khung soạn đề (văn bản) → tải về file Word để soạn rồi tải lên lại. */
function downloadSkeleton(text: string, name: string) {
  const head = [
    '# KHUNG SOẠN ĐỀ',
    'Cách dùng: thay nội dung trong ngoặc vuông bằng câu hỏi thật, ghi đáp án sau “Đáp án:” (hoặc “Answer:”, “答案：”). Giữ nguyên các dòng bắt đầu bằng “[Phần]” và “[Đoạn dẫn]”; dán bài đọc ngay dưới dòng “[Đoạn dẫn]”. Câu nào chưa soạn cứ để nguyên. Soạn xong lưu file, vào trang soạn câu hỏi bấm “Nhập từ Word / dán đề” để tải lên.',
    '',
  ];
  saveBlob(textToDocx([...head, text].join('\n')), `${name}.docx`);
}

type ImportTarget = { title: string; drafts: number; example: string; skeleton: string; count: number; prompt: (notes: NoteOptions) => string };

/** Mẫu cách soạn đúng phần đang dán (theo dạng câu, ngôn ngữ, đoạn dẫn của phần). */
function SectionSample({ target, onInsert }: { target: ImportTarget; onInsert: (text: string) => void }) {
  return (
    <div className="rounded-sm border border-sun-500/40 bg-sun-100/50 p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 basis-60 text-[13px] text-ink">
          <b>Mẫu cách soạn phần này.</b> Đoạn dẫn / bài đọc đặt dưới dòng <code className="rounded-xs bg-white px-1">[Đoạn dẫn]</code>, ngay trước câu đầu tiên dùng nó. Khung chú thích (kiến thức, công thức, ví dụ) đặt dưới dòng <code className="rounded-xs bg-white px-1">[Chú thích]</code>, ngay trên câu cần khung. Câu có phương án cố định (TRUE / FALSE / NOT GIVEN, √ ×, chỉ chữ cái A B C) chỉ cần ghi đáp án.
        </p>
      </div>
      <pre className="max-h-[34vh] overflow-auto whitespace-pre-wrap break-words rounded-xs border border-ivory-200 bg-white p-2.5 font-mono text-[12px] leading-5 text-ink">{target.example}</pre>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => onInsert(target.example)}>
          <Plus aria-hidden className="size-4" /> Chèn mẫu vào ô dán
        </Button>
        <Button size="sm" variant="secondary" onClick={() => onInsert(target.skeleton)} title="Chèn khung đủ mọi câu của phần — sửa trực tiếp trong ô dán">
          <ClipboardPaste aria-hidden className="size-4" /> Chèn khung cả phần ({target.count} câu)
        </Button>
        <Button size="sm" variant="ghost" onClick={() => downloadSkeleton(target.skeleton, 'khung-phan-de')}>
          <FileDown aria-hidden className="size-4" /> Tải khung phần này (Word)
        </Button>
        <CopyPromptButton build={target.prompt} label="Chép prompt AI cho phần này" className="h-8" />
      </div>
      <NotesPicker compact className="mt-2" />
    </div>
  );
}

export function ImportDialog({
  open,
  onClose,
  onImport,
  target,
  quiet,
}: {
  open: boolean;
  onClose: () => void;
  onImport: (qs: AssessmentQuestion[], r: AssessmentImportResult) => void;
  target?: ImportTarget | null;
  /** Không báo "Đã thêm" (nơi gọi còn bước xác nhận) */
  quiet?: boolean;
}) {
  const file = useImportAssessmentFile();
  const [text, setText] = useState('');
  const [showEx, setShowEx] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const accept = (r: AssessmentImportResult) => {
    // Mã câu mới do trình soạn cấp (không trùng câu đã có)
    const qs = r.questions.map((q) => ({ ...q, id: newId() }));
    if (!qs.length) return toast.error(r.warnings[0] ?? 'Không nhận ra câu hỏi nào. Bấm “Xem ví dụ các dạng” để xem cách ghi.');
    onImport(qs, r);
    const kinds = Object.entries(r.stats.byType)
      .map(([t, n]) => `${n} ${QUESTION_TYPE_INFO[t as AssessmentQuestionType].short.toLowerCase()}`)
      .join(', ');
    if (!target && !quiet) toast.success(`Đã thêm ${qs.length} câu: ${kinds}`);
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
      title={target ? `Dán câu hỏi vào phần: ${target.title || '(không tên)'}` : 'Nhập câu hỏi từ đề có sẵn'}
      description={
        target
          ? `Câu nhận được thay lần lượt ${target.drafts} câu khung (✎) của phần này — giữ điểm của câu khung; đoạn dẫn mới (nếu có) thay đoạn dẫn cũ; câu dư thêm vào cuối phần. Đáp án: dòng “Đáp án:” / “Answer:”, bảng đáp án cuối đề, hoặc phương án in đậm / gạch chân trong Word.`
          : 'Nhận đủ 6 dạng: trắc nghiệm một / nhiều đáp án, Đúng – Sai, trả lời ngắn, điền khuyết, tự luận. Đáp án: dòng “Đáp án:”, bảng đáp án cuối đề, hoặc phương án in đậm / gạch chân / tô đỏ trong Word.'
      }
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
          {target && (
            <div className="mb-3">
              <SectionSample target={target} onInsert={insert} />
            </div>
          )}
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

/**
 * Khe giữa hai câu: rê chuột vào (hoặc chạm trên điện thoại) hiện vạch "Chèn vào đây" →
 * chọn dạng câu để chèn đúng chỗ, hoặc thêm khung chú thích phía trên câu bên dưới.
 */
function InsertSlot({
  at,
  open,
  hidden,
  onOpen,
  onClose,
  onInsert,
  onNote,
}: {
  at: number;
  open: boolean;
  hidden?: boolean;
  onOpen: () => void;
  onClose: () => void;
  onInsert: (t: AssessmentQuestionType) => void;
  onNote?: () => void;
}) {
  return (
    <li className={cn('group/slot relative h-5 list-none', open && 'z-40')}>
      {!hidden && (
        <button
          type="button"
          onClick={open ? onClose : onOpen}
          aria-expanded={open}
          aria-label={`Chèn câu hỏi hoặc khung chú thích vào vị trí câu ${at + 1}`}
          className={cn(
            'absolute inset-x-0 top-1/2 z-10 flex -translate-y-1/2 items-center gap-2 py-1.5 opacity-0 transition-opacity focus-visible:opacity-100 group-hover/slot:opacity-100 max-md:opacity-70',
            open && 'opacity-100 max-md:opacity-100',
          )}
        >
          <span className="h-0.5 flex-1 rounded-full bg-sky-600/50" />
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-600 px-2.5 py-0.5 text-[12px] font-semibold text-white shadow">
            <Plus aria-hidden className="size-3.5" /> Chèn vào đây
          </span>
          <span className="h-0.5 flex-1 rounded-full bg-sky-600/50" />
        </button>
      )}
      {open && (
        <>
          <button type="button" aria-label="Đóng menu chèn" tabIndex={-1} className="fixed inset-0 z-30 cursor-default" onClick={onClose} />
          <div
            role="menu"
            onKeyDown={(e) => e.key === 'Escape' && onClose()}
            className="absolute left-1/2 top-full z-40 mt-1 w-[min(92vw,560px)] -translate-x-1/2 rounded-sm border border-ivory-300 bg-white p-2.5 shadow-lg"
          >
            <p className="mb-1.5 px-1 text-[12.5px] font-medium text-muted">Chèn câu mới vào vị trí câu {at + 1}</p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {QUESTION_TYPES.map((t, k) => (
                <button
                  key={t}
                  type="button"
                  role="menuitem"
                  autoFocus={k === 0}
                  onClick={() => onInsert(t)}
                  className="flex min-h-10 items-center gap-1.5 rounded-xs border border-ivory-300 px-2.5 py-1.5 text-left text-[12.5px] font-medium hover:border-navy-300 hover:bg-ivory-100"
                >
                  <Plus aria-hidden className="size-4 shrink-0 text-sky-600" />
                  <span className="min-w-0">{QUESTION_TYPE_INFO[t].short}</span>
                </button>
              ))}
            </div>
            {onNote && (
              <button
                type="button"
                role="menuitem"
                onClick={onNote}
                className="mt-1.5 flex min-h-10 w-full items-center gap-1.5 rounded-xs border border-dashed border-amber-600/50 bg-amber-100/60 px-2.5 py-1.5 text-left text-[12.5px] font-medium hover:bg-amber-100"
              >
                <StickyNote aria-hidden className="size-4 shrink-0 text-amber-600" /> Khung chú thích phía trên câu {at + 1}
              </button>
            )}
          </div>
        </>
      )}
    </li>
  );
}

export function QuestionCard({
  q,
  index,
  count,
  bare,
  label,
  sectionStart,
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
  /** Chỉ sửa nội dung (không kéo thả, chuyển vị trí, nhân bản, xoá) — dùng khi sửa riêng một mã đề */
  bare?: boolean;
  label?: string;
  /** Câu mở đầu phần: khung chú thích đầu có thể là khung của cả phần */
  sectionStart?: boolean;
}) {
  const set = (patch: Partial<AssessmentQuestion>) => onChange({ ...q, ...patch } as AssessmentQuestion);
  const parts = noteParts(q, !!sectionStart);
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
        {!bare && (
        <button
          type="button"
          onPointerDown={onDragStart}
          aria-label={`Kéo để chuyển câu ${index + 1} đến vị trí khác`}
          title="Giữ và kéo để chuyển câu đến vị trí mong muốn"
          className="-ml-1 grid h-8 w-6 shrink-0 cursor-grab touch-none place-items-center rounded-xs text-subtle hover:bg-ivory-100 hover:text-navy-700 active:cursor-grabbing"
        >
          <GripVertical aria-hidden className="size-4" />
        </button>
        )}
        <span className="rounded-xs bg-navy-900 px-2 py-0.5 font-serif text-[14px] font-semibold text-ivory-50">{label ?? `Câu ${index + 1}`}</span>
        {q.draft && (
          <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[12px] font-medium text-warning" title="Câu khung do “Tạo đề” sinh ra — sửa nội dung là hết dấu này">
            ✎ Câu khung
          </span>
        )}
        <select
          aria-label="Dạng câu hỏi"
          value={q.type}
          onChange={(e) => {
            const next = blankQuestion(e.target.value as AssessmentQuestionType);
            onChange({ ...next, id: q.id, prompt: q.prompt, points: q.points, image: q.image, section: q.section, intro: q.intro, note: q.note, notePos: q.notePos, noteSection: q.noteSection } as AssessmentQuestion);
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
          {!bare && count > 2 && (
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
          {!bare && (
          <>
          <Button variant="ghost" size="sm" className="px-2" aria-label="Lên" disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUp aria-hidden className="size-4" />
          </Button>
          <Button variant="ghost" size="sm" className="px-2" aria-label="Xuống" disabled={index === count - 1} onClick={() => onMove(1)}>
            <ArrowDown aria-hidden className="size-4" />
          </Button>
          </>
          )}
          {q.note === undefined && (
            <Button variant="ghost" size="sm" className="px-2" title="Thêm khung chú thích in trong khung viền phía trên câu này (lưu ý, gợi ý, ghi chú…)" onClick={() => onChange({ ...q, note: '' })}>
              <StickyNote aria-hidden className="size-4 text-amber-600" /> <span className="hidden md:inline">Chú thích</span>
            </Button>
          )}
          {q.intro === undefined && (
            <Button variant="ghost" size="sm" className="px-2" title="Thêm đoạn dẫn dùng chung in trước câu này (hướng dẫn, bài đọc, hội thoại…)" onClick={() => onChange({ ...q, intro: '' })}>
              <TextQuote aria-hidden className="size-4" /> <span className="hidden md:inline">Đoạn dẫn</span>
            </Button>
          )}
          {!bare && (
          <>
          <Button variant="ghost" size="sm" className="px-2" aria-label="Nhân bản câu" onClick={onCopy}>
            <Copy aria-hidden className="size-4" />
          </Button>
          <Button variant="ghost" size="sm" className="px-2 text-critical" aria-label="Xóa câu" onClick={onRemove}>
            <Trash2 aria-hidden className="size-4" />
          </Button>
          </>
          )}
        </span>
      </div>
      {q.note !== undefined && (
        <div className="mb-3 rounded-xs border-2 border-amber-600/40 bg-amber-100/50 p-2.5">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <StickyNote aria-hidden className="size-4 shrink-0 text-amber-600" />
            <span className="text-[12.5px] font-medium text-navy-800">Khung chú thích</span>
            {(parts.question.length > 0 || !noteBoxes(q.note).length) && (
              <>
                <span className="text-[12px] text-muted">{parts.section.length ? 'Chú thích câu:' : ''}</span>
                <NotePosToggle pos={notePosOf(q)} onChange={(p) => onChange(withNotePos([q], new Set([q.id]), p)[0])} />
              </>
            )}
            <span className="hidden text-[12px] text-subtle lg:inline">— in trong khung viền; dòng chỉ có --- tách thành khung riêng</span>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto h-7 px-2 text-[12.5px] text-critical"
              onClick={() => {
                const rest = { ...q };
                delete rest.note;
                delete rest.notePos;
                delete rest.noteSection;
                onChange(rest);
              }}
            >
              Bỏ khung
            </Button>
          </div>
          <Textarea
            data-note=""
            aria-label="Nội dung khung chú thích"
            rows={Math.min(8, Math.max(2, (q.note.match(/\n/g)?.length ?? 0) + 1))}
            maxLength={4000}
            className="min-h-0 bg-white text-[13.5px]"
            value={q.note}
            placeholder="Ví dụ: Lưu ý: Học sinh làm câu 1 – 5 vào giấy thi. / Gợi ý: dùng công thức S = a × b…"
            onChange={(e) => onChange({ ...q, note: e.target.value })}
          />
          {sectionStart && noteBoxes(q.note).length > 0 && (
            <label className="mt-1.5 flex cursor-pointer items-start gap-1.5 text-[12.5px] text-navy-800">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-amber-600"
                checked={parts.section.length > 0}
                onChange={(e) => onChange({ ...q, noteSection: e.target.checked ? 1 : 0 })}
              />
              <span>
                Khung đầu tiên là <b>chú thích của phần</b> (luôn in phía trên câu, không đổi khi đưa chú thích câu xuống dưới)
                {parts.section.length > 0 && <span className="text-muted"> · còn {parts.question.length} khung chú thích riêng của câu</span>}
              </span>
            </label>
          )}
        </div>
      )}
      {q.intro !== undefined && (
        <div className="mb-3 rounded-xs border-l-4 border-sky-600 bg-sky-100/40 p-2.5">
          <div className="mb-1 flex items-center gap-2">
            <span className="text-[12.5px] font-medium text-navy-800">Đoạn dẫn in trước câu này</span>
            <span className="hidden text-[12px] text-subtle sm:inline">— hướng dẫn phần, bài đọc, hội thoại… dùng chung cho các câu sau</span>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto h-7 px-2 text-[12.5px] text-critical"
              onClick={() => {
                const rest = { ...q };
                delete rest.intro;
                onChange(rest);
              }}
            >
              Bỏ đoạn dẫn
            </Button>
          </div>
          <Textarea
            aria-label="Đoạn dẫn dùng chung"
            rows={Math.min(10, Math.max(2, (q.intro.match(/\n/g)?.length ?? 0) + 1))}
            className="min-h-0 bg-white text-[13.5px]"
            value={q.intro}
            placeholder="Ví dụ: Read the passage and answer questions 21–25. / Đọc văn bản sau và trả lời các câu hỏi…"
            onChange={(e) => onChange({ ...q, intro: e.target.value })}
          />
        </div>
      )}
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

/** Sửa nội dung câu khung → hết là câu khung (chỉ đổi đoạn dẫn / tên phần thì vẫn giữ dấu ✎). */
function touch(prev: AssessmentQuestion, next: AssessmentQuestion): AssessmentQuestion {
  if (!prev.draft || !next.draft) return next;
  const core = (q: AssessmentQuestion) => JSON.stringify({ ...q, intro: undefined, note: undefined, notePos: undefined, noteSection: undefined, section: undefined, draft: undefined });
  if (core(prev) === core(next)) return next;
  const out = { ...next };
  delete out.draft;
  return out;
}

const sec = (q: AssessmentQuestion | undefined) => q?.section ?? '';

/** Vị trí đầu – cuối (tính cả) của dãy câu liền nhau cùng phần với câu i. */
function runAt(qs: AssessmentQuestion[], i: number): [number, number] {
  let s = i;
  let e = i;
  while (s > 0 && sec(qs[s - 1]) === sec(qs[i])) s--;
  while (e < qs.length - 1 && sec(qs[e + 1]) === sec(qs[i])) e++;
  return [s, e];
}

/** Đầu mỗi phần (đề tạo từ mẫu): tên phần sửa được, số câu – điểm, dán câu hỏi vào đúng phần. */
function SectionBar({ title, count, points, drafts, onRename, onPaste, onAdd }: { title: string; count: number; points: number; drafts: number; onRename: (t: string) => void; onPaste: () => void; onAdd: () => void }) {
  return (
    <li className="list-none rounded-sm border border-navy-300/60 bg-navy-100/60 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <PencilLine aria-hidden className="size-4 shrink-0 text-navy-700" />
        <input
          aria-label="Tên phần"
          value={title}
          maxLength={300}
          placeholder="(không có tên phần)"
          onChange={(e) => onRename(e.target.value)}
          className="h-8 min-w-0 flex-1 basis-52 rounded-xs border border-transparent bg-transparent px-1.5 font-serif text-[15px] font-semibold text-navy-900 hover:border-navy-300 focus:border-navy-700 focus:bg-white focus:outline-none"
        />
        <span className="text-[12.5px] text-muted">
          {count} câu · <b className="tabular text-ink">{fmtScore(points)}</b>đ{drafts > 0 && <span className="text-warning"> · còn {drafts} câu khung</span>}
        </span>
        <span className="ml-auto flex gap-1">
          <Button size="sm" variant={drafts > 0 ? 'primary' : 'secondary'} onClick={onPaste}>
            <ClipboardPaste aria-hidden className="size-4" /> <span className="hidden sm:inline">Dán câu hỏi vào phần này</span>
            <span className="sm:hidden">Dán câu</span>
          </Button>
          <Button size="sm" variant="ghost" className="px-2" onClick={onAdd} title="Thêm một câu vào cuối phần này">
            <Plus aria-hidden className="size-4" />
          </Button>
        </span>
      </div>
    </li>
  );
}

export function QuestionEditor({
  initial,
  totalPoints,
  hasSubmissions,
  saving,
  onSave,
  promptInfo,
  draftKey,
  version,
}: {
  initial: AssessmentQuestion[];
  totalPoints: number;
  hasSubmissions: boolean;
  saving: boolean;
  /** Trả về false nếu lưu không được (giữ thay đổi và bản nháp) */
  onSave: (qs: AssessmentQuestion[]) => Promise<boolean | void>;
  /** Khoá bản nháp lưu tạm trên máy (localStorage) — có thì tự lưu tạm trong lúc soạn */
  draftKey?: string;
  /** Phiên bản đề trên máy chủ (updatedAt) — để biết bản nháp có cũ hơn bản đã lưu không */
  version?: string;
  /** Thông tin đề (môn, mẫu, thời gian…) để sinh prompt cho AI */
  promptInfo?: ExamPromptInfo;
}) {
  const [aiOpen, setAiOpen] = useState(false);
  const [bank, setBank] = useState<'pick' | 'save' | null>(null);
  // Bản nháp lưu tạm trên máy (lỡ tải lại trang / mất mạng): mở lại thì khôi phục
  const [draft] = useState(() => {
    const d = draftKey ? readDraft<AssessmentQuestion[]>(draftKey) : null;
    return d && Array.isArray(d.data) && JSON.stringify(d.data) !== JSON.stringify(initial) ? d : null;
  });
  const [restored, setRestored] = useState(() => (draft ? { at: draft.at, stale: !!version && draft.base !== version } : null));
  const [pushing, setPushing] = useState(false);
  const [qs, setQs] = useState<AssessmentQuestion[]>(() => draft?.data ?? initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [importing, setImporting] = useState(false);
  /** Dán câu vào một phần: chỉ số câu đầu của phần đó */
  const [pasteAt, setPasteAt] = useState<number | null>(null);
  const [pointing, setPointing] = useState(false);
  const [preview, setPreview] = useState(false);
  const raw = totalRawPoints(qs.filter((q) => q.points > 0));
  const dirty = useMemo(() => JSON.stringify(qs) !== saved, [qs, saved]);
  // Đang gửi lên máy chủ: xoá nháp; gửi lỗi thì nháp được ghi lại
  useLocalDraft(draftKey, draft?.base ?? version ?? '', qs, dirty && !pushing);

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

  const sectioned = isSectioned(qs);
  // Câu mở đầu phần: khung chú thích đầu có thể là khung của cả phần (luôn ở trên câu)
  const starts = noteStarts(qs);
  const drafts = draftCount(qs);
  const renameRun = (i: number, title: string) =>
    commit((c) => {
      const [s, e] = runAt(c, i);
      return c.map((x, k) => (k >= s && k <= e ? { ...x, section: title } : x));
    }, `sec:${i}`);
  const addToRun = (i: number) =>
    commit((c) => {
      const [, e] = runAt(c, i);
      const last = c[e];
      const nq = { ...blankQuestion(last.type), points: last.points, ...(last.section ? { section: last.section } : {}) } as AssessmentQuestion;
      return [...c.slice(0, e + 1), nq, ...c.slice(e + 1)];
    });
  /**
   * Câu dán / tải lên vào đề khung: thay lần lượt các câu khung (giữ điểm, tên phần), câu dư thêm cuối phần.
   * `onlyRun`: dán vào một phần; không có → dựa vào dòng "[Phần] …" trong file để đưa câu về đúng phần.
   */
  const fillFrom = (add: AssessmentQuestion[], r: AssessmentImportResult, onlyRun?: number) => {
    const f = fillDrafts(qs, add, { headings: r.headings, answered: r.answered, onlyRun });
    commit(f.questions.map((q) => (q.prompt.trim() || q.type === 'FILL_BLANK' ? q : ({ ...q, prompt: '…' } as AssessmentQuestion))));
    const parts = [f.replaced && `Đã điền ${f.replaced} câu khung`, f.added && `thêm ${f.added} câu`, f.skipped && `${f.skipped} câu còn để khung (chưa soạn)`].filter(Boolean);
    toast.success(parts.join(', ') || 'Không có thay đổi', { description: f.replaced ? 'Kiểm tra lại đáp án các câu vừa điền rồi bấm Lưu câu hỏi.' : undefined });
  };
  const pasteIntoRun = (i: number, add: AssessmentQuestion[], r: AssessmentImportResult) => fillFrom(add, r, i);

  // ── Chèn câu / khung chú thích vào giữa đề ──
  /** Khe chèn đang mở menu (chỉ số vị trí chèn) */
  const [slot, setSlot] = useState<number | null>(null);
  /** Vị trí chèn của ô "Thêm câu hỏi" phía trên: -1 = cuối đề */
  const [topAt, setTopAt] = useState(-1);
  const topPos = topAt > qs.length - 1 ? -1 : topAt;
  /** Cuộn tới câu vừa chèn và đặt con trỏ vào ô cần gõ */
  const focusLater = (id: string, selector: string) =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const card = listRef.current?.querySelector<HTMLElement>(`[data-qid="${id}"]`);
        card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
      }),
    );
  /** Chèn câu mới vào vị trí `at` (câu đang ở `at` lùi xuống); câu mới thuộc cùng phần với câu bên dưới / bên trên. */
  const insertAt = (at: number, t: AssessmentQuestionType) => {
    const s = sec(qs[at] ?? qs[at - 1]);
    const nq = (s ? { ...blankQuestion(t), section: s } : blankQuestion(t)) as AssessmentQuestion;
    update([...qs.slice(0, at), nq, ...qs.slice(at)]);
    setSlot(null);
    if (topAt >= 0 && at <= topAt) setTopAt(topAt + 1);
    focusLater(nq.id, 'textarea[aria-label="Nội dung câu hỏi"]');
    if (at < qs.length) toast.success(`Đã chèn câu mới vào vị trí câu ${at + 1}`);
  };
  /** Thêm khung chú thích phía trên câu thứ `at` */
  const addNote = (at: number) => {
    const q = qs[at];
    setSlot(null);
    if (!q) return;
    if (q.note === undefined) commit((c) => c.map((x) => (x.id === q.id ? ({ ...x, note: '' } as AssessmentQuestion) : x)));
    focusLater(q.id, 'textarea[data-note]');
  };
  /** Mẫu + khung soạn cho phần chứa câu i */
  const targetOf = (i: number): ImportTarget => {
    const [s, e] = runAt(qs, i);
    const run = qs.slice(s, e + 1);
    return {
      title: sec(qs[s]),
      drafts: run.filter((x) => x.draft).length,
      example: sectionExample(run, s + 1),
      skeleton: skeletonText(run, { startNo: s + 1, headings: false }),
      count: run.length,
      prompt: (notes) => examAiPrompt(run, { ...promptInfo, notes, start: promptInfo?.restart ? (promptInfo.start ?? 1) : (promptInfo?.start ?? 1) + s }),
    };
  };
  const goFirstDraft = () => {
    const first = qs.find((q) => q.draft);
    if (!first) return;
    if (preview) setPreview(false);
    requestAnimationFrame(() => listRef.current?.querySelector(`[data-qid="${first.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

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
    setPushing(true);
    const ok = await onSave(cleaned);
    setPushing(false);
    if (ok === false) return;
    setSaved(JSON.stringify(qs));
    setRestored(null);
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
      {restored && (
        <div role="status" className="mb-4 flex flex-wrap items-center gap-2 rounded-sm border border-sun-600/40 bg-sun-100 px-3 py-2 text-[13px] text-navy-900">
          <History aria-hidden className="size-4 shrink-0 text-amber-600" />
          <span className="min-w-0 flex-1">
            Đã khôi phục bản đang soạn dở chưa lưu (lưu tạm lúc <b>{draftTime(restored.at)}</b>). Bấm <b>Lưu câu hỏi</b> để lưu lên máy chủ.
            {restored.stale && <span className="block text-warning">Lưu ý: đề trên máy chủ đã được sửa sau bản nháp này (vd ở trang in đề / máy khác) — lưu bản nháp sẽ ghi đè lên bản đó.</span>}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="text-critical"
            onClick={() => {
              commit(JSON.parse(saved) as AssessmentQuestion[]);
              setRestored(null);
              toast.message('Đã bỏ bản nháp, dùng bản đã lưu — bấm Hoàn tác nếu muốn lấy lại');
            }}
          >
            Bỏ bản nháp, dùng bản đã lưu
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setRestored(null)}>
            Giữ bản nháp
          </Button>
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {undoRedo}
        <Button variant="secondary" size="sm" onClick={() => setImporting(true)}>
          <FileUp aria-hidden className="size-4" /> Nhập từ Word / dán đề
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setBank('pick')}>
          <Library aria-hidden className="size-4 text-leaf-600" /> Lấy từ ngân hàng
        </Button>
        {qs.length > drafts && (
          <Button variant="secondary" size="sm" onClick={() => setBank('save')} title="Cất câu của đề này để dùng lại cho các đề sau">
            <Library aria-hidden className="size-4" /> Lưu vào ngân hàng
          </Button>
        )}
        {qs.length > 0 && (
          <Button variant="secondary" size="sm" onClick={() => setAiOpen(true)} title="Chép prompt mô tả đúng cấu trúc đề — dán vào ChatGPT / Gemini / Claude để AI soạn nội dung">
            <Bot aria-hidden className="size-4 text-grape-600" /> Prompt cho AI
          </Button>
        )}
        {(sectioned || drafts > 0) && (
          <Button variant="secondary" size="sm" onClick={() => downloadSkeleton(skeletonText(qs), 'khung-soan-de')} title="Tải file Word có đủ các phần, đoạn dẫn và câu khung — soạn trong Word rồi bấm “Nhập từ Word” để tải lên">
            <FileDown aria-hidden className="size-4" /> Tải khung đề (Word)
          </Button>
        )}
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
      {drafts > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-sm border border-warning/30 bg-warning-soft px-3 py-2 text-[13px] text-warning">
          <PencilLine aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">
            Còn <b>{drafts}</b>/{qs.length} câu khung (✎) chưa soạn. Bấm <b>Dán câu hỏi vào phần này</b> ở đầu mỗi phần (có mẫu cách soạn), hoặc <b>Tải khung đề (Word)</b> → soạn trong Word → <b>Nhập từ Word</b>: câu tự vào đúng phần.
          </span>
          <Button size="sm" variant="secondary" onClick={goFirstDraft}>
            Đến câu khung đầu tiên
          </Button>
        </div>
      )}
      {qs.length > 0 && (
        <div className="-mt-2 mb-4 flex flex-wrap items-center gap-1.5 text-[12.5px]">
          {examGroups(qs).map((p) => (
            <span key={p.id} className="max-w-full truncate rounded-full bg-ivory-200 px-2.5 py-0.5 text-muted">
              {p.kind ? PART_NAMES[p.kind] : p.title || 'Phần chung'}: <b className="tabular text-ink">{fmtScore(p.points)}đ</b> · {p.questions.length} câu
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

      {!preview && qs.length > 0 && (
        <section className="mb-4 rounded-sm border border-sky-600/25 bg-sky-100/30 p-3" aria-label="Thêm câu hỏi">
          <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[13.5px] font-semibold text-navy-900">Thêm câu hỏi</span>
            <label className="flex items-center gap-1.5 text-[13px] text-muted">
              vào
              <select
                aria-label="Vị trí chèn câu mới"
                value={topPos}
                onChange={(e) => setTopAt(Number(e.target.value))}
                className="h-8 max-w-[170px] rounded-xs border border-ivory-300 bg-white px-2 text-[13px] text-ink"
              >
                <option value={-1}>cuối đề</option>
                <option value={0}>đầu đề (trước câu 1)</option>
                {qs.slice(0, -1).map((_, k) => (
                  <option key={k} value={k + 1}>
                    sau câu {k + 1}
                  </option>
                ))}
              </select>
            </label>
            <span className="hidden text-[12px] text-subtle md:inline">· Mẹo: rê chuột vào khoảng trống giữa hai câu để chèn ngay tại chỗ đó</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
            {QUESTION_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => insertAt(topPos < 0 ? qs.length : topPos, t)}
                className="flex min-h-10 items-center gap-1.5 rounded-sm border border-dashed border-sky-600/40 bg-white px-2.5 py-1.5 text-left text-[12.5px] font-medium hover:border-navy-300 hover:bg-ivory-100"
              >
                <Plus aria-hidden className="size-4 shrink-0 text-sky-600" />
                <span className="min-w-0">{QUESTION_TYPE_INFO[t].short}</span>
              </button>
            ))}
            <button
              type="button"
              disabled={topPos < 0 || qs[topPos]?.note !== undefined}
              title={topPos < 0 ? 'Chọn vị trí “đầu đề” hoặc “sau câu …” để đặt khung chú thích phía trên câu đó' : qs[topPos]?.note !== undefined ? `Câu ${topPos + 1} đã có khung chú thích` : `Thêm khung chú thích phía trên câu ${topPos + 1}`}
              onClick={() => addNote(topPos)}
              className="flex min-h-10 items-center gap-1.5 rounded-sm border border-dashed border-amber-600/50 bg-amber-100/60 px-2.5 py-1.5 text-left text-[12.5px] font-medium hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <StickyNote aria-hidden className="size-4 shrink-0 text-amber-600" />
              <span className="min-w-0">Khung chú thích{topPos >= 0 ? ` (trên câu ${topPos + 1})` : ''}</span>
            </button>
          </div>
        </section>
      )}

      <NotePosPanel className="mb-4" questions={qs} onApply={(ids, pos) => commit((c) => withNotePos(c, ids, pos))} />

      {qs.length === 0 ? (
        <EmptyState title="Chưa có câu hỏi" description="Thêm câu hỏi bằng các nút bên dưới, hoặc nhập nhanh từ file Word đề kiểm tra có sẵn." />
      ) : preview ? (
        <ol className="space-y-4">
          {toPublicQuestions(qs).map((pq, i, all) => (
            <Fragment key={pq.id}>
              <QuestionContext list={all} index={i} tag="li" />
              <li className="rounded-sm border border-ivory-300 bg-ivory-50 p-4">
                {noteParts(pq, starts.has(pq.id)).question.length > 0 && (
                  <div className="mb-2 flex flex-wrap items-center justify-end gap-1.5 text-[12px] text-muted">
                    Chú thích câu:
                    <NotePosToggle size="xs" pos={notePosOf(pq)} onChange={(p) => commit((c) => withNotePos(c, new Set([pq.id]), p))} />
                  </div>
                )}
                <QuestionNote q={pq} at="above" start={starts.has(pq.id)} />
                <QuestionIntro text={pq.intro} />
                <QuestionHead index={i} type={pq.type} points={pq.points} />
                <QuestionPrompt q={pq} className="text-[15px]" />
                <QuestionNote q={pq} at="middle" start={starts.has(pq.id)} />
                <AnswerInput q={pq} value={undefined} onChange={() => undefined} />
                <QuestionNote q={pq} at="below" start={starts.has(pq.id)} />
              </li>
            </Fragment>
          ))}
        </ol>
      ) : (
        <ol ref={listRef}>
          {qs.map((q, i) => (
            <Fragment key={q.id}>
              {sectioned && i > 0 && sec(qs[i - 1]) !== sec(q) && <li aria-hidden className="h-4 list-none" />}
              {sectioned && (i === 0 || sec(qs[i - 1]) !== sec(q)) && (
                <SectionBar
                  title={sec(q)}
                  count={runAt(qs, i)[1] - i + 1}
                  points={qs.slice(i, runAt(qs, i)[1] + 1).reduce((t, x) => t + x.points, 0)}
                  drafts={qs.slice(i, runAt(qs, i)[1] + 1).filter((x) => x.draft).length}
                  onRename={(t) => renameRun(i, t)}
                  onPaste={() => setPasteAt(i)}
                  onAdd={() => addToRun(i)}
                />
              )}
              {dropBefore === q.id && <DropLine to={drag!.to} />}
              <InsertSlot
                at={i}
                open={slot === i}
                hidden={!!drag}
                onOpen={() => setSlot(i)}
                onClose={() => setSlot(null)}
                onInsert={(t) => insertAt(i, t)}
                onNote={q.note === undefined ? () => addNote(i) : undefined}
              />
              <QuestionCard
                q={q}
                index={i}
                sectionStart={starts.has(q.id)}
                count={qs.length}
                onChange={(nq) => commit((c) => c.map((x) => (x.id === q.id ? touch(x, nq) : x)), q.id)}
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
          <InsertSlot at={qs.length} open={slot === qs.length} hidden={!!drag} onOpen={() => setSlot(qs.length)} onClose={() => setSlot(null)} onInsert={(t) => insertAt(qs.length, t)} />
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
                onClick={() => {
                  const s = sec(qs[qs.length - 1]);
                  update([...qs, s ? ({ ...blankQuestion(t), section: s } as AssessmentQuestion) : blankQuestion(t)]);
                }}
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
          <p className="min-w-0 flex-1 truncate text-[13px] text-muted">
            Có thay đổi chưa lưu<span className="hidden sm:inline"> · đã giữ tạm trên máy này (tải lại trang vẫn còn)</span>
          </p>
          {undoRedo}
          <Button
            variant="ghost"
            size="sm"
            title="Trả về bản đã lưu (vẫn hoàn tác lại được)"
            onClick={() => {
              commit(JSON.parse(saved) as AssessmentQuestion[]);
              setRestored(null);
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

      <ImportDialog
        open={importing}
        onClose={() => setImporting(false)}
        onImport={(add, r) =>
          drafts > 0
            ? fillFrom(add, r)
            : update([
                ...qs,
                ...add.map((q, k) => {
                  // Dòng "[Phần] Dạng 1: …" trong bài dán → tên phần của câu (đề tự soạn, không có câu khung)
                  const h = r.headings?.[k]?.trim();
                  const withSec = h && !q.section ? ({ ...q, section: h.slice(0, 200) } as AssessmentQuestion) : q;
                  return withSec.prompt.trim() || withSec.type === 'FILL_BLANK' ? withSec : ({ ...withSec, prompt: '…' } as AssessmentQuestion);
                }),
              ])
        }
      />
      <ImportDialog
        open={pasteAt !== null && pasteAt < qs.length}
        onClose={() => setPasteAt(null)}
        target={pasteAt !== null && pasteAt < qs.length ? targetOf(pasteAt) : null}
        onImport={(add, r) => pasteAt !== null && pasteIntoRun(pasteAt, add, r)}
      />
      <BankPickerDialog
        open={bank === 'pick'}
        onClose={() => setBank(null)}
        usedIds={new Set(qs.flatMap((q) => (q.bankId ? [q.bankId] : [])))}
        onPick={(add) => {
          const s = sec(qs[qs.length - 1]);
          update([...qs, ...add.map((q) => (s ? ({ ...q, section: s } as AssessmentQuestion) : q))]);
          toast.success(`Đã chèn ${add.length} câu vào cuối đề. Bấm Lưu câu hỏi để giữ.`);
        }}
      />
      <SaveToBankDialog
        open={bank === 'save'}
        onClose={() => setBank(null)}
        questions={qs}
        source={promptInfo?.examName}
        initial={{ subject: promptInfo?.subject || 'Tin học', gradeLevel: /\d+/.exec(promptInfo?.gradeLabel ?? '')?.[0] ?? '' }}
      />
      <Dialog open={aiOpen} onClose={() => setAiOpen(false)} size="lg" title="Soạn đề bằng AI" description="Prompt mô tả đúng cấu trúc đề này (các phần, số câu, dạng câu, điểm, lời dẫn) và định dạng nhập đề — AI trả về là dán vào được ngay.">
        {aiOpen && (
          <AiPromptPanel
            title="Prompt cho cả đề"
            note={drafts > 0 ? `Kết quả AI dán vào “Nhập từ Word / dán đề”: câu tự thay ${drafts} câu khung theo đúng phần.` : 'Đề không còn câu khung: câu AI soạn sẽ được thêm vào cuối đề.'}
            build={(topic, notes) => examAiPrompt(qs, { ...promptInfo, topic, notes })}
          />
        )}
      </Dialog>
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

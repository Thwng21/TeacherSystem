'use client';

/**
 * Sửa trực tiếp trên tờ đề xem trước: bấm vào chữ nào trên trang là sửa chữ đó.
 * Tờ đề (ExamSheet) gắn `data-edit` cho từng chỗ sửa được:
 *   L:<trường bố cục>      tên đề, môn, lớp, thời gian, ghi chú, tên trường…
 *   S:<id câu đầu phần>    tên phần
 *   Q:<id>:prompt | intro | text | opt:<k> | stmt:<k>   nội dung câu, đoạn dẫn, phương án, ý Đúng/Sai
 *   Q:<id>                 cả câu → bảng sửa đầy đủ (đáp án, ảnh, điểm…)
 * Phương án / ý của mã đề đã trộn được tìm lại trong đề gốc theo nội dung (`data-text`).
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Check, ChevronDown, Eraser, Italic, Palette, PencilLine, Plus, Underline, X } from 'lucide-react';
import { toast } from 'sonner';
import { EDIT_BORDER_LABELS, EDIT_BORDERS, EDIT_FONTS, EDIT_SIZES, noteParts, noteStarts, questionNumbers, type AssessmentQuestion, type EditStyle, type PaperLayout } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { Dialog } from '@/components/ui/dialog';
import { QuestionCard } from './question-editor';
import { isNoteBelow, NotePosToggle, withNotePos } from './note-position';

const LAYOUT_LABEL: Partial<Record<keyof PaperLayout, string>> = {
  agency: 'Đơn vị chủ quản',
  school: 'Tên trường',
  examName: 'Tên đề',
  subject: 'Môn',
  gradeLabel: 'Lớp / khối',
  schoolYear: 'Năm học',
  duration: 'Thời gian làm bài',
  note: 'Ghi chú dưới tiêu đề',
  subtitle: 'Dòng phụ dưới tên phiếu',
  endText: 'Dòng kết thúc',
};

type Field = { kind: 'layout'; key: keyof PaperLayout } | { kind: 'section'; id: string } | { kind: 'q'; id: string; part: 'prompt' | 'intro' | 'note' | 'text' } | { kind: 'opt'; id: string; index: number } | { kind: 'stmt'; id: string; index: number };

interface Editing {
  field: Field;
  label: string;
  value: string;
  multiline: boolean;
  rect: DOMRect;
  el: HTMLElement;
  /** mã chỗ sửa (data-edit) — khoá định dạng trong layout.styles */
  key: string;
  /** khung / ô bảng (có viền, nền khung) hay chữ trên dòng */
  box: boolean;
}

/** Câu bị thay riêng trong mã đề đang in → sửa ở thẻ Mã đề (sửa đề gốc không đổi được câu đó) */
function replacedInPrint(layout: PaperLayout, id: string) {
  const codes = layout.printCodes.length ? layout.codes.filter((c) => layout.printCodes.includes(c.code)) : layout.codes;
  return codes.some((c) => c.replace?.[id]);
}

export function PaperInlineEditor({
  enabled,
  containerRef,
  layout,
  questions,
  onLayout,
  onQuestions,
  onPick,
}: {
  /** Chế độ chọn câu (định dạng nhiều câu): bấm vào câu trên tờ đề = chọn / bỏ chọn câu đó, không mở ô sửa */
  onPick?: (id: string) => void;
  enabled: boolean;
  containerRef: RefObject<HTMLElement | null>;
  layout: PaperLayout;
  questions: AssessmentQuestion[];
  onLayout: <K extends keyof PaperLayout>(k: K, v: PaperLayout[K]) => void;
  onQuestions: (qs: AssessmentQuestion[]) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [full, setFull] = useState<AssessmentQuestion | null>(null);
  const [saving, setSaving] = useState(false);
  // Giữ dữ liệu mới nhất cho trình nghe sự kiện gắn một lần
  const latest = useRef({ layout, questions, onPick });
  latest.current = { layout, questions, onPick };

  useEffect(() => {
    const root = containerRef.current;
    if (!root || !enabled) return;
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-edit]');
      if (!el || !root.contains(el)) return;
      e.preventDefault();
      e.stopPropagation();
      const { layout: l, questions: qs, onPick: pick } = latest.current;
      const [kind, id, part, idx] = (el.dataset.edit ?? '').split(':');
      if (pick) {
        // Chọn câu: bấm vào bất kỳ chỗ nào của câu (hoặc tên phần → câu đầu phần)
        if ((kind === 'Q' || kind === 'S') && qs.some((x) => x.id === id)) pick(id);
        return;
      }
      const rect = el.getBoundingClientRect();
      const open = (field: Field, label: string, value: string, multiline: boolean) =>
        setEditing({ field, label, value, multiline, rect, el, key: el.dataset.edit ?? '', box: el.tagName === 'TD' || el.tagName === 'P' || el.tagName === 'DIV' });

      if (kind === 'L') {
        const key = id as keyof PaperLayout;
        if (typeof l[key] === 'string') open({ kind: 'layout', key }, LAYOUT_LABEL[key] ?? 'Sửa', l[key] as string, key === 'note' || key === 'subtitle');
        return;
      }
      const q = qs.find((x) => x.id === id);
      if (!q) return;
      if (replacedInPrint(l, id)) {
        toast.info('Câu này đã được thay riêng trong mã đề đang in', { description: 'Sửa câu đó ở thẻ “Mã đề” của bài.' });
        return;
      }
      if (kind === 'S') return open({ kind: 'section', id }, 'Tên phần (đổi cho cả phần)', q.section ?? '', false);
      if (part === 'prompt') return open({ kind: 'q', id, part: 'prompt' }, 'Nội dung câu hỏi', q.prompt, true);
      if (part === 'note') return open({ kind: 'q', id, part: 'note' }, 'Khung chú thích (để trống = bỏ khung)', q.note ?? '', true);
      if (part === 'intro') return open({ kind: 'q', id, part: 'intro' }, 'Đoạn dẫn / lời dẫn (dùng chung cho các câu sau)', q.intro ?? '', true);
      if (part === 'text' && q.type === 'FILL_BLANK') return open({ kind: 'q', id, part: 'text' }, 'Đoạn điền khuyết — đáp án đặt trong [ngoặc vuông]', q.text, true);
      const shown = el.dataset.text ?? '';
      if (part === 'opt' && (q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE')) {
        // Mã đề đã trộn: tìm phương án trong đề gốc theo nội dung; không thấy thì theo vị trí
        const k = q.options.indexOf(shown);
        const index = k >= 0 ? k : Number(idx);
        if (q.options[index] !== undefined) return open({ kind: 'opt', id, index }, `Phương án ${String.fromCharCode(65 + index)} (theo đề gốc)`, q.options[index], false);
      }
      if (part === 'stmt' && q.type === 'TRUE_FALSE') {
        const k = q.statements.findIndex((s) => s.text === shown);
        const index = k >= 0 ? k : Number(idx);
        if (q.statements[index]) return open({ kind: 'stmt', id, index }, `Ý ${String.fromCharCode(97 + index)})`, q.statements[index].text, true);
      }
      // Bấm vào chỗ khác của câu → sửa đầy đủ
      setEditing(null);
      setFull(structuredClone(q));
    };
    root.addEventListener('click', onClick, true);
    return () => root.removeEventListener('click', onClick, true);
  }, [enabled, containerRef]);

  useEffect(() => {
    if (!enabled) setEditing(null);
  }, [enabled]);

  const saveQuestion = async (next: AssessmentQuestion) => {
    // Sửa nội dung câu khung → không còn là câu khung
    const done = { ...next, draft: undefined } as AssessmentQuestion;
    return onQuestions(questions.map((x) => (x.id === done.id ? done : x)));
  };

  const commit = async (value: string) => {
    if (!editing) return;
    const f = editing.field;
    if (f.kind === 'layout') {
      onLayout(f.key, value as never);
      setEditing(null);
      return;
    }
    const q = questions.find((x) => x.id === f.id);
    if (!q) return setEditing(null);
    if (f.kind !== 'q' || (f.part !== 'intro' && f.part !== 'note')) {
      if (!value.trim() && f.kind !== 'section') return toast.error('Nội dung không được để trống');
    }
    setSaving(true);
    let ok = true;
    if (f.kind === 'section') {
      // Đổi tên cả dãy câu liền nhau cùng phần
      const i = questions.findIndex((x) => x.id === f.id);
      const old = questions[i].section;
      const next = [...questions];
      for (let j = i; j < next.length && next[j].section === old; j++) next[j] = { ...next[j], section: value.trim() || undefined };
      for (let j = i - 1; j >= 0 && next[j].section === old; j--) next[j] = { ...next[j], section: value.trim() || undefined };
      ok = await onQuestions(next);
    } else if (f.kind === 'q') {
      const patch = f.part === 'intro' ? { intro: value.trim() || undefined } : f.part === 'note' ? { note: value.trim() || undefined } : f.part === 'text' ? { text: value } : { prompt: value };
      ok = await saveQuestion({ ...q, ...patch } as AssessmentQuestion);
    } else if (f.kind === 'opt' && (q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE')) {
      ok = await saveQuestion({ ...q, options: q.options.map((o, k) => (k === f.index ? value : o)) });
    } else if (f.kind === 'stmt' && q.type === 'TRUE_FALSE') {
      ok = await saveQuestion({ ...q, statements: q.statements.map((s, k) => (k === f.index ? { ...s, text: value } : s)) });
    }
    setSaving(false);
    if (ok) setEditing(null);
  };

  /** Ô sửa khung chú thích: đổi ngay vị trí khung (trên / dưới câu) */
  const noteExtra = () => {
    const f = editing?.field;
    if (!f || f.kind !== 'q' || f.part !== 'note') return undefined;
    const q = questions.find((x) => x.id === f.id);
    if (!q || !noteParts(q, noteStarts(questions).has(q.id)).question.length) return undefined;
    return (
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12.5px] text-navy-800">
        Vị trí chú thích câu:
        <NotePosToggle
          pos={isNoteBelow(q) ? 'below' : 'above'}
          onChange={async (p) => {
            setSaving(true);
            await onQuestions(withNotePos(questions, new Set([q.id]), p));
            setSaving(false);
          }}
        />
      </div>
    );
  };

  // Số câu như in trên trang (mỗi phần có thể đánh số lại từ 1) + tên phần cho rõ
  const fullNo = full ? (questionNumbers(questions, layout.restartNumbering, layout.startNumber).get(full.id) ?? 0) : 0;
  const fullSec = full ? (questions.find((x) => x.id === full.id)?.section ?? '').split(':')[0].trim() : '';
  return (
    <>
      {editing && (
        <Popover
          key={`${editing.label}-${editing.rect.top}-${editing.rect.left}`}
          editing={editing}
          saving={saving}
          onCancel={() => setEditing(null)}
          onSave={(v) => void commit(v)}
          style={layout.styles?.[editing.key]}
          extra={noteExtra()}
          onStyle={(s) => {
            // Định dạng áp ngay lên tờ đề (lưu cùng bố cục: "Lưu bố cục", hoặc tự lưu khi in / tải file)
            const next = { ...(latest.current.layout.styles ?? {}) };
            if (s && Object.keys(s).length) next[editing.key] = s;
            else delete next[editing.key];
            onLayout('styles', next);
          }}
        />
      )}
      <Dialog
        open={!!full}
        onClose={() => setFull(null)}
        size="lg"
        title={full ? `Sửa câu ${fullNo}${fullSec ? ` — ${fullSec}` : ''}` : ''}
        description="Sửa nội dung, phương án, đáp án, ảnh, điểm của câu — lưu xong tờ đề cập nhật ngay."
        footer={
          <>
            <Button variant="ghost" onClick={() => setFull(null)}>
              Huỷ
            </Button>
            <Button
              loading={saving}
              onClick={async () => {
                if (!full) return;
                setSaving(true);
                const ok = await saveQuestion(full);
                setSaving(false);
                if (ok) setFull(null);
              }}
            >
              <Check aria-hidden className="size-4" /> Lưu câu
            </Button>
          </>
        }
      >
        {full && (
          <ol className="list-none">
            <QuestionCard
              q={full}
              index={0}
              count={1}
              bare
              label={`Câu ${fullNo}`}
              sectionStart={noteStarts(questions).has(full.id)}
              onChange={setFull}
              onMove={() => undefined}
              onMoveTo={() => undefined}
              onDragStart={() => undefined}
              dragging={false}
              onCopy={() => undefined}
              onRemove={() => undefined}
            />
          </ol>
        )}
      </Dialog>
    </>
  );
}

/** Ô sửa nổi ngay dưới (hoặc trên) chữ vừa bấm. */
function Popover({
  editing,
  saving,
  onCancel,
  onSave,
  style,
  onStyle,
  extra,
}: {
  /** Nút thêm dưới ô sửa (vd vị trí khung chú thích) */
  extra?: ReactNode;
  editing: Editing;
  saving: boolean;
  onCancel: () => void;
  onSave: (v: string) => void;
  style: EditStyle | undefined;
  onStyle: (s: EditStyle | null) => void;
}) {
  const [value, setValue] = useState(editing.value);
  const boxRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const [fmt, setFmt] = useState(fmtOpenPref || !!style);

  // Đặt ô sửa ngay dưới chữ đang sửa (thiếu chỗ thì lên trên); trang cuộn hay đổi cỡ thì đi theo
  useLayoutEffect(() => {
    const place = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.min(fmt ? 480 : 460, vw - 24);
      const h = boxRef.current?.offsetHeight ?? 160;
      const r = editing.el.isConnected ? editing.el.getBoundingClientRect() : editing.rect;
      const below = r.bottom + 8 + h < vh;
      const top = below ? r.bottom + 8 : Math.max(12, r.top - h - 8);
      const left = Math.min(Math.max(12, r.left), vw - width - 12);
      setPos({ top, left, width });
    };
    place();
    window.addEventListener('resize', place);
    document.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', place, true);
    };
  }, [editing, fmt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    // Bấm ra ngoài ô sửa (kể cả bấm sang chữ khác trên trang) → đóng ô này
    const outside = (e: Event) => {
      if (!boxRef.current?.contains(e.target as Node)) onCancel();
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', outside, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', outside, true);
    };
  }, [onCancel]);

  const rows = Math.min(10, Math.max(2, Math.ceil(value.length / 48) + value.split('\n').length - 1));
  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-label={editing.label}
      className="animate-pop fixed z-[60] rounded-md border border-sky-600/40 bg-white p-3 shadow-[0_12px_32px_-8px_rgb(18_33_58/0.35)]"
      style={pos ? { top: pos.top, left: pos.left, width: pos.width, maxHeight: 'calc(100dvh - 24px)', overflowY: 'auto' } : { opacity: 0, pointerEvents: 'none', top: 0, left: 0 }}
    >
      <p className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-sky-700">
        <PencilLine aria-hidden className="size-3.5" /> {editing.label}
      </p>
      {editing.multiline ? (
        <textarea
          autoFocus
          rows={rows}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onSave(value);
          }}
          onFocus={(e) => e.currentTarget.select()}
          className="block w-full resize-y rounded-sm border border-ivory-300 px-2.5 py-2 text-[14px] leading-6 outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20"
        />
      ) : (
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSave(value);
          }}
          onFocus={(e) => e.currentTarget.select()}
          className="block h-10 w-full rounded-sm border border-ivory-300 px-2.5 text-[14px] outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20"
        />
      )}
      {extra}
      <button
        type="button"
        aria-expanded={fmt}
        onClick={() => {
          fmtOpenPref = !fmt;
          setFmt(!fmt);
        }}
        className="mt-2 inline-flex items-center gap-1.5 rounded-xs px-1 py-0.5 text-[12.5px] font-medium text-navy-700 hover:bg-ivory-100"
      >
        <Palette aria-hidden className="size-3.5" /> Định dạng: màu, khung, viền, phông, cỡ chữ
        <ChevronDown aria-hidden className={cn('size-3.5 transition-transform', fmt && 'rotate-180')} />
      </button>
      {fmt && <FormatBar style={style} box={editing.box} onChange={onStyle} />}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="mr-auto text-[11.5px] text-subtle">{editing.multiline ? 'Ctrl + Enter để lưu · Esc để huỷ' : 'Enter để lưu · Esc để huỷ'}</span>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          <X aria-hidden className="size-3.5" /> Huỷ
        </Button>
        <Button size="sm" loading={saving} onClick={() => onSave(value)}>
          <Check aria-hidden className="size-3.5" /> Lưu
        </Button>
      </div>
    </div>
  );
}

/** Lần mở ô sửa sau vẫn giữ thanh định dạng mở / đóng như lần trước */
let fmtOpenPref = false;

const TEXT_COLORS = ['#000000', '#c00000', '#e36c09', '#1f4e79', '#1a37a8', '#0f7b8a', '#2e7d32', '#7030a0', '#595959'];
const FILL_COLORS = ['#fff2cc', '#fde9d9', '#fce4ec', '#deebf7', '#ddf4f7', '#e2f0d9', '#ede7f6', '#f2f2f2', '#1f3a8a'];
const BORDER_COLORS = ['#000000', '#1a37a8', '#c00000', '#e36c09', '#2e7d32', '#7030a0', '#7f7f7f'];

/** Thanh định dạng: đổi đến đâu tờ đề đổi ngay đến đó. Ô "Mặc định" = bỏ định dạng riêng, dùng kiểu sẵn của tờ đề. */
export function FormatBar({ style, box, onChange }: { style: EditStyle | undefined; box: boolean; onChange: (s: EditStyle | null) => void }) {
  const s = style ?? {};
  const put = (patch: Partial<EditStyle>) => {
    const next: EditStyle = { ...s, ...patch };
    (Object.keys(next) as (keyof EditStyle)[]).forEach((k) => next[k] === undefined && delete next[k]);
    onChange(Object.keys(next).length ? next : null);
  };
  const toggle = (k: 'bold' | 'italic' | 'underline') => put({ [k]: s[k] ? undefined : true });
  const sel = 'h-8 min-w-0 rounded-xs border border-ivory-300 bg-white px-2 text-[12.5px] outline-none focus:border-sky-600';
  return (
    <div className="mt-2 space-y-2.5 rounded-sm border border-ivory-200 bg-ivory-50 p-2.5">
      <div className="grid grid-cols-[minmax(0,1fr)_88px] gap-2">
        <select aria-label="Phông chữ" className={sel} value={s.font ?? ''} onChange={(e) => put({ font: e.target.value || undefined })}>
          <option value="">Phông: mặc định</option>
          {EDIT_FONTS.map((f) => (
            <option key={f.key} value={f.key} style={{ fontFamily: f.css }}>
              {f.name}
            </option>
          ))}
        </select>
        <select aria-label="Cỡ chữ" className={sel} value={s.size ?? ''} onChange={(e) => put({ size: e.target.value ? Number(e.target.value) : undefined })}>
          <option value="">Cỡ: mặc định</option>
          {EDIT_SIZES.map((n) => (
            <option key={n} value={n}>
              {n} pt
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <ToolBtn on={!!s.bold} label="Chữ đậm" onClick={() => toggle('bold')}>
          <Bold aria-hidden className="size-3.5" />
        </ToolBtn>
        <ToolBtn on={!!s.italic} label="Chữ nghiêng" onClick={() => toggle('italic')}>
          <Italic aria-hidden className="size-3.5" />
        </ToolBtn>
        <ToolBtn on={!!s.underline} label="Gạch chân" onClick={() => toggle('underline')}>
          <Underline aria-hidden className="size-3.5" />
        </ToolBtn>
        {box && (
          <>
            <span aria-hidden className="mx-1 h-5 w-px bg-ivory-300" />
            {(
              [
                ['left', 'Căn trái', AlignLeft],
                ['center', 'Căn giữa', AlignCenter],
                ['right', 'Căn phải', AlignRight],
                ['justify', 'Căn đều hai bên', AlignJustify],
              ] as const
            ).map(([k, label, Icon]) => (
              <ToolBtn key={k} on={s.align === k} label={label} onClick={() => put({ align: s.align === k ? undefined : k })}>
                <Icon aria-hidden className="size-3.5" />
              </ToolBtn>
            ))}
          </>
        )}
        {style && (
          <button type="button" onClick={() => onChange(null)} className="ml-auto inline-flex items-center gap-1 rounded-xs px-1.5 py-1 text-[12px] text-critical hover:bg-white">
            <Eraser aria-hidden className="size-3.5" /> Xoá định dạng
          </button>
        )}
      </div>
      <Swatches label="Màu chữ" value={s.color} colors={TEXT_COLORS} onPick={(c) => put({ color: c })} />
      <Swatches label={box ? 'Màu nền khung' : 'Tô nền chữ'} value={s.bg} colors={FILL_COLORS} onPick={(c) => put({ bg: c })} />
      <div>
        <p className="mb-1 text-[11.5px] font-medium text-muted">{box ? 'Viền khung' : 'Viền quanh chữ'}</p>
        <div className="flex flex-wrap gap-1">
          <PillBtn on={!s.border} onClick={() => put({ border: undefined })}>
            Mặc định
          </PillBtn>
          {EDIT_BORDERS.map((b) => (
            <PillBtn key={b} on={s.border === b} onClick={() => put({ border: b })}>
              {EDIT_BORDER_LABELS[b]}
            </PillBtn>
          ))}
        </div>
      </div>
      {s.border !== 'none' && <Swatches label="Màu viền" value={s.borderColor} colors={BORDER_COLORS} onPick={(c) => put({ borderColor: c })} />}
    </div>
  );
}

function ToolBtn({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn('grid size-8 place-items-center rounded-xs border', on ? 'border-navy-700 bg-navy-700 text-white' : 'border-ivory-300 bg-white text-ink hover:border-navy-300')}
    >
      {children}
    </button>
  );
}

function PillBtn({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn('h-7 max-w-full truncate rounded-full border px-2.5 text-[12px]', on ? 'border-navy-700 bg-navy-700 text-white' : 'border-ivory-300 bg-white text-ink hover:border-navy-300')}
    >
      {children}
    </button>
  );
}

/** Ô màu: "Mặc định" + bảng màu gợi ý + chọn màu bất kỳ. */
function Swatches({ label, value, colors, onPick }: { label: string; value: string | undefined; colors: string[]; onPick: (c: string | undefined) => void }) {
  const custom = value && !colors.includes(value) ? value : undefined;
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1 text-[11.5px] font-medium text-muted">{label}</p>
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          aria-pressed={!value}
          title="Mặc định"
          onClick={() => onPick(undefined)}
          className={cn('h-7 rounded-full border px-2.5 text-[12px]', !value ? 'border-navy-700 bg-navy-700 text-white' : 'border-ivory-300 bg-white hover:border-navy-300')}
        >
          Mặc định
        </button>
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={value === c}
            aria-label={`Màu ${c}`}
            title={c}
            onClick={() => onPick(c)}
            className={cn('size-7 rounded-full border-2 transition', value === c ? 'border-sky-600 ring-2 ring-sky-600/30' : 'border-white shadow-[0_0_0_1px_rgb(0_0_0/0.15)] hover:scale-110')}
            style={{ background: c }}
          />
        ))}
        <label title="Chọn màu khác" className={cn('relative grid size-7 cursor-pointer place-items-center rounded-full border-2', custom ? 'border-sky-600' : 'border-dashed border-ivory-300')} style={custom ? { background: custom } : undefined}>
          {!custom && <Plus aria-hidden className="size-3.5 text-muted" />}
          <input type="color" aria-label={`${label}: màu khác`} value={value ?? '#000000'} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
        </label>
      </div>
    </div>
  );
}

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
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Check, PencilLine, X } from 'lucide-react';
import { toast } from 'sonner';
import { questionNumbers, type AssessmentQuestion, type PaperLayout } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { QuestionCard } from './question-editor';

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
}: {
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
  const latest = useRef({ layout, questions });
  latest.current = { layout, questions };

  useEffect(() => {
    const root = containerRef.current;
    if (!root || !enabled) return;
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-edit]');
      if (!el || !root.contains(el)) return;
      e.preventDefault();
      e.stopPropagation();
      const { layout: l, questions: qs } = latest.current;
      const [kind, id, part, idx] = (el.dataset.edit ?? '').split(':');
      const rect = el.getBoundingClientRect();
      const open = (field: Field, label: string, value: string, multiline: boolean) => setEditing({ field, label, value, multiline, rect, el });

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

  // Số câu như in trên trang (mỗi phần có thể đánh số lại từ 1) + tên phần cho rõ
  const fullNo = full ? (questionNumbers(questions, layout.restartNumbering, layout.startNumber).get(full.id) ?? 0) : 0;
  const fullSec = full ? (questions.find((x) => x.id === full.id)?.section ?? '').split(':')[0].trim() : '';
  return (
    <>
      {editing && <Popover key={`${editing.label}-${editing.rect.top}-${editing.rect.left}`} editing={editing} saving={saving} onCancel={() => setEditing(null)} onSave={(v) => void commit(v)} />}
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
function Popover({ editing, saving, onCancel, onSave }: { editing: Editing; saving: boolean; onCancel: () => void; onSave: (v: string) => void }) {
  const [value, setValue] = useState(editing.value);
  const boxRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);

  // Đặt ô sửa ngay dưới chữ đang sửa (thiếu chỗ thì lên trên); trang cuộn hay đổi cỡ thì đi theo
  useLayoutEffect(() => {
    const place = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.min(460, vw - 24);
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
  }, [editing]);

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
      style={pos ? { top: pos.top, left: pos.left, width: pos.width } : { opacity: 0, pointerEvents: 'none', top: 0, left: 0 }}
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

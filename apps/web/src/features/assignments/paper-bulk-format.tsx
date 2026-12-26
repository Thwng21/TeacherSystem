'use client';

/**
 * Định dạng nhiều câu cùng lúc trên tờ đề: chọn tất cả / theo phần / khoảng câu / bấm từng câu trên trang,
 * chọn chỗ áp dụng (dòng câu hỏi, phương án, khung chú thích…) rồi đổi phông, cỡ, màu, căn lề, đậm, nghiêng…
 * Chỉ thuộc tính vừa đổi được ghi vào từng chỗ — định dạng riêng khác của từng câu được giữ nguyên.
 */
import { useMemo, useState } from 'react';
import { CheckSquare, MousePointerClick, X } from 'lucide-react';
import { examGroups, noteFrames, putStyles, sectionRuns, styleAt, type AssessmentQuestion, type EditStyle, type PaperLayout } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { FormatBar } from './paper-inline-edit';

type Part = 'head' | 'opts' | 'snote' | 'note' | 'intro' | 'section';
const PARTS: { k: Part; label: string; hint: string }[] = [
  { k: 'head', label: 'Dòng câu hỏi', hint: '“Câu 1.” và lời câu — căn lề áp cho cả dòng' },
  { k: 'opts', label: 'Phương án / ý', hint: 'Phương án A B C D, các ý a) b) c) d), đoạn điền khuyết' },
  { k: 'snote', label: 'Khung theo dạng', hint: 'Khung chú thích đầu dạng / phần chứa các câu đã chọn' },
  { k: 'note', label: 'Khung theo câu', hint: 'Khung chú thích riêng của từng câu' },
  { k: 'intro', label: 'Đoạn dẫn', hint: 'Bài đọc / lời dẫn trước câu' },
  { k: 'section', label: 'Tên phần', hint: 'Tiêu đề phần chứa các câu đã chọn' },
];

/** Các mã định dạng (data-edit) của một câu theo chỗ áp dụng. */
function keysOf(q: AssessmentQuestion, parts: Set<Part>): string[] {
  const out: string[] = [];
  if (parts.has('head')) out.push(`Q:${q.id}:head`);
  if (parts.has('opts')) {
    if (q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') q.options.forEach((_, k) => out.push(`Q:${q.id}:opt:${k}`));
    if (q.type === 'TRUE_FALSE') q.statements.forEach((_, k) => out.push(`Q:${q.id}:stmt:${k}`));
    if (q.type === 'FILL_BLANK') out.push(`Q:${q.id}:text`);
  }
  if (parts.has('intro') && q.intro?.trim()) out.push(`Q:${q.id}:intro`);
  return out;
}

/** Thuộc tính giống nhau ở mọi chỗ (để thanh định dạng hiện đúng trạng thái chung). */
function common(styles: Record<string, EditStyle>, keys: string[]): EditStyle {
  if (!keys.length) return {};
  const first = styleAt(styles, keys[0]) ?? {};
  const out: EditStyle = {};
  (Object.keys(first) as (keyof EditStyle)[]).forEach((f) => {
    if (keys.every((k) => styleAt(styles, k)?.[f] === first[f])) (out as Record<string, unknown>)[f] = first[f];
  });
  return out;
}

export function BulkFormatPanel({
  questions,
  layout,
  onLayout,
  selected,
  onSelected,
  picking,
  onPicking,
  onClose,
}: {
  questions: AssessmentQuestion[];
  layout: PaperLayout;
  onLayout: <K extends keyof PaperLayout>(k: K, v: PaperLayout[K]) => void;
  selected: Set<string>;
  onSelected: (s: Set<string>) => void;
  picking: boolean;
  onPicking: (v: boolean) => void;
  onClose: () => void;
}) {
  const [parts, setParts] = useState<Set<Part>>(() => new Set<Part>(['head', 'opts']));
  const [from, setFrom] = useState('1');
  const [to, setTo] = useState(String(questions.length));
  const runs = useMemo(() => sectionRuns(questions), [questions]);
  const styles = layout.styles ?? {};

  const keys = useMemo(() => {
    const out: string[] = [];
    questions.forEach((q) => selected.has(q.id) && out.push(...keysOf(q, parts)));
    const groups = new Set(examGroups(questions).filter((g) => g.questions.some((q) => selected.has(q.id))).map((g) => g.id));
    noteFrames(questions).forEach((f) => {
      if (f.ofSection ? parts.has('snote') && groups.has(f.group) : parts.has('note') && selected.has(f.key.split(':')[1])) out.push(f.key);
    });
    if (parts.has('section'))
      runs.forEach(([s, e]) => {
        if (questions[s].section && questions.slice(s, e + 1).some((q) => selected.has(q.id))) out.push(`S:${questions[s].id}`);
      });
    return out;
  }, [questions, selected, parts, runs]);
  const shown = common(styles, keys);
  const anyStyled = keys.some((k) => styleAt(styles, k));

  const apply = (next: EditStyle | null) => {
    if (!keys.length) return;
    // Chỉ những thuộc tính vừa đổi so với trạng thái chung
    const fields = new Set([...Object.keys(next ?? {}), ...Object.keys(shown)] as (keyof EditStyle)[]);
    const changed = [...fields].filter((f) => next?.[f] !== shown[f]);
    onLayout(
      'styles',
      putStyles(styles, keys, questions, (old) => {
        if (!next) return null;
        const cur: Record<string, unknown> = { ...old };
        changed.forEach((f) => (next[f] === undefined ? delete cur[f] : (cur[f] = next[f])));
        return cur as EditStyle;
      }),
    );
  };

  const ids = (s: number, e: number) => questions.slice(s, e + 1).map((q) => q.id);
  const allOn = (list: string[]) => list.length > 0 && list.every((id) => selected.has(id));
  const toggleMany = (list: string[]) => {
    const next = new Set(selected);
    if (allOn(list)) list.forEach((id) => next.delete(id));
    else list.forEach((id) => next.add(id));
    onSelected(next);
  };
  const chip = (on: boolean) =>
    cn('h-7 max-w-[240px] truncate rounded-full border px-2.5 text-[12px] font-semibold transition-colors', on ? 'border-sky-600 bg-sky-600 text-white' : 'border-ivory-300 bg-white text-navy-800 hover:border-sky-600/50');

  return (
    <section
      aria-label="Định dạng nhiều câu"
      className="fixed bottom-3 right-3 z-50 max-h-[min(78vh,640px)] w-[min(560px,calc(100vw-1.5rem))] overflow-y-auto rounded-md border border-sky-600/40 bg-white p-3 shadow-[0_16px_40px_-12px_rgb(18_33_58/0.45)] print:hidden"
    >
      <div className="flex items-center gap-2">
        <CheckSquare aria-hidden className="size-4 text-sky-700" />
        <h3 className="text-[13.5px] font-semibold text-navy-900">Định dạng nhiều câu cùng lúc</h3>
        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[12px] font-semibold text-sky-700" aria-live="polite">
          Đã chọn {selected.size}/{questions.length} câu
        </span>
        <button type="button" aria-label="Đóng định dạng nhiều câu" onClick={onClose} className="ml-auto grid size-7 place-items-center rounded-xs text-muted hover:bg-ivory-100">
          <X aria-hidden className="size-4" />
        </button>
      </div>

      {/* Chọn câu */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="text-[12.5px] font-medium text-navy-800">Chọn:</span>
        <button type="button" aria-pressed={allOn(questions.map((q) => q.id))} onClick={() => toggleMany(questions.map((q) => q.id))} className={chip(allOn(questions.map((q) => q.id)))}>
          Tất cả câu ({questions.length})
        </button>
        {runs.length > 1 &&
          runs.map(([s, e]) => {
            const list = ids(s, e);
            const name = questions[s].section?.trim() || (s === e ? `Câu thứ ${s + 1}` : `Câu thứ ${s + 1}–${e + 1}`);
            return (
              <button key={s} type="button" aria-pressed={allOn(list)} title={`${name} (${list.length} câu)`} onClick={() => toggleMany(list)} className={chip(allOn(list))}>
                {name} ({list.length})
              </button>
            );
          })}
        {selected.size > 0 && (
          <button type="button" onClick={() => onSelected(new Set())} className="h-7 rounded-full px-2 text-[12px] text-critical hover:bg-coral-100">
            Bỏ chọn
          </button>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12.5px] text-navy-800">
        <span>Từ câu thứ</span>
        <span className="block w-16">
          <Input type="number" min={1} max={questions.length} value={from} onChange={(e) => setFrom(e.target.value)} className="h-7 text-[12.5px]" aria-label="Từ câu thứ" />
        </span>
        <span>đến</span>
        <span className="block w-16">
          <Input type="number" min={1} max={questions.length} value={to} onChange={(e) => setTo(e.target.value)} className="h-7 text-[12.5px]" aria-label="Đến câu thứ" />
        </span>
        <Button
          size="sm"
          variant="secondary"
          className="h-7"
          onClick={() => {
            const a = Math.max(1, Math.min(questions.length, Math.round(Number(from)) || 1));
            const b = Math.max(1, Math.min(questions.length, Math.round(Number(to)) || questions.length));
            const next = new Set(selected);
            ids(Math.min(a, b) - 1, Math.max(a, b) - 1).forEach((id) => next.add(id));
            onSelected(next);
          }}
        >
          Thêm vào chọn
        </Button>
        <button
          type="button"
          aria-pressed={picking}
          onClick={() => onPicking(!picking)}
          title="Bật: bấm vào câu trên tờ đề để chọn / bỏ chọn (tạm tắt ô sửa chữ)"
          className={cn('ml-auto inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[12px] font-semibold', picking ? 'border-sun-600 bg-sun-500 text-navy-900' : 'border-ivory-300 bg-white text-navy-800 hover:border-sun-600')}
        >
          <MousePointerClick aria-hidden className="size-3.5" /> {picking ? 'Đang chọn bằng cách bấm trên trang' : 'Bấm câu trên trang để chọn'}
        </button>
      </div>

      {/* Chỗ áp dụng */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="text-[12.5px] font-medium text-navy-800">Áp dụng cho:</span>
        {PARTS.map((p) => {
          const on = parts.has(p.k);
          return (
            <button
              key={p.k}
              type="button"
              role="checkbox"
              aria-checked={on}
              title={p.hint}
              onClick={() => {
                const next = new Set(parts);
                if (on) next.delete(p.k);
                else next.add(p.k);
                setParts(next);
              }}
              className={cn('h-7 rounded-full border px-2.5 text-[12px] font-semibold', on ? 'border-navy-700 bg-navy-700 text-white' : 'border-ivory-300 bg-white text-navy-800 hover:border-navy-300')}
            >
              {on ? '✓ ' : ''}
              {p.label}
            </button>
          );
        })}
      </div>

      {keys.length ? (
        <FormatBar style={anyStyled ? shown : undefined} box onChange={apply} />
      ) : (
        <p className="mt-2 rounded-sm bg-ivory-50 px-3 py-2 text-[12.5px] text-muted">{selected.size ? 'Các câu đã chọn không có phần này — chọn chỗ áp dụng khác.' : 'Chọn câu (tất cả, theo phần, khoảng câu hoặc bấm trên trang) để định dạng.'}</p>
      )}
      <p className="mt-1.5 text-[11.5px] text-subtle">Đổi đến đâu tờ đề đổi đến đó · lưu cùng bố cục (“Lưu bố cục”, hoặc tự lưu khi in / tải file) · câu đã chọn có viền xanh nét đứt trên trang.</p>
    </section>
  );
}

/** Viền đánh dấu các câu đang chọn trên tờ đề (chỉ trên màn hình, không in / không xuất). */
export function SelectedOutline({ ids }: { ids: Set<string> }) {
  if (!ids.size) return null;
  const sel = [...ids].map((id) => `.print-area [data-edit="Q:${id.replace(/["\\]/g, '')}"]`).join(',\n');
  return <style>{`@media screen { ${sel} { outline: 2px dashed #0284c7; outline-offset: 2px; background: rgb(2 132 199 / 0.05); } }`}</style>;
}

'use client';

/**
 * "Tự tạo mẫu theo ý": thầy cô chọn số câu, chia thành các dạng bài (vd 20 câu trả lời ngắn = 4 dạng × 5 câu),
 * chọn chèn khung chú thích (mỗi dạng / mỗi câu) → xem mẫu cách viết, chèn khung đủ câu vào ô dán,
 * hoặc chép prompt để AI soạn đúng cấu trúc đó.
 */
import { useMemo, useState } from 'react';
import { ClipboardPaste, Copy, Layers, Minus, Plus, Trash2 } from 'lucide-react';
import {
  addNoteSamples,
  buildExamQuestions,
  examAiPrompt,
  MAX_QUESTIONS,
  QUESTION_TYPE_INFO,
  QUESTION_TYPES,
  sectionExample,
  sectionRuns,
  skeletonText,
  type AssessmentQuestionType,
  type ExamBlock,
  type SampleLang,
} from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { copyPrompt, NotesPicker, useNotesPref } from '@/features/exams/ai-prompt';
import { cn } from '@/lib/cn';

interface Group {
  name: string;
  type: AssessmentQuestionType;
  count: number;
  /** Số câu do thầy cô tự đặt: giữ nguyên khi sửa dạng khác (các dạng còn lại tự chia phần dư) */
  fixed?: boolean;
}

const MAX_GROUPS = 10;
const LANGS: { v: SampleLang; label: string }[] = [
  { v: 'vi', label: 'Tiếng Việt' },
  { v: 'en', label: 'Tiếng Anh' },
  { v: 'zh', label: 'Tiếng Trung' },
];
const VIEWS = [
  { v: 'sample', label: 'Mẫu cách viết' },
  { v: 'skeleton', label: 'Khung đủ câu' },
  { v: 'prompt', label: 'Prompt AI' },
] as const;
type View = (typeof VIEWS)[number]['v'];

const defaultName = (i: number) => `Dạng ${i + 1}`;
/** Tên dạng thầy cô chưa đặt (để trống hoặc vẫn là "Dạng k") */
const isGeneric = (g: Group, i: number) => !g.name.trim() || g.name.trim() === defaultName(i);

/** Chia `total` câu đều cho `n` dạng (dạng đầu nhận phần dư), giữ tên + dạng câu đã chọn. */
function resplit(groups: Group[], total: number, n: number): Group[] {
  const t = Math.max(1, Math.min(MAX_QUESTIONS, Math.round(total) || 1));
  const k = Math.max(1, Math.min(MAX_GROUPS, Math.round(n) || 1, t));
  const base = Math.floor(t / k);
  return Array.from({ length: k }, (_, i) => ({
    // Tên mặc định "Dạng k" đánh số lại theo vị trí mới (khi xoá / thêm dạng)
    name: groups[i] && !/^Dạng \d+$/.test(groups[i].name.trim()) ? groups[i].name : defaultName(i),
    type: groups[i]?.type ?? groups[groups.length - 1]?.type ?? 'SHORT_ANSWER',
    count: base + (i < t % k ? 1 : 0),
  }));
}

/**
 * Đổi số câu dạng `i`, giữ nguyên tổng: phần chênh lệch chia đều cho các dạng chưa cố định
 * (không đủ chỗ thì chia lại cho mọi dạng khác). Dạng vừa sửa được cố định.
 */
function setCount(groups: Group[], i: number, c: number): Group[] {
  const n = groups.length;
  if (n === 1) return [{ ...groups[0], count: Math.max(1, Math.min(MAX_QUESTIONS, Math.round(c) || 1)) }];
  const total = groups.reduce((t, g) => t + g.count, 0);
  const v = Math.max(1, Math.min(total - (n - 1), Math.round(c) || 1));
  const others = groups.map((_, k) => k).filter((k) => k !== i);
  let free = others.filter((k) => !groups[k].fixed);
  const keptSum = (fr: number[]) => others.filter((k) => !fr.includes(k)).reduce((t, k) => t + groups[k].count, 0);
  if (!free.length || total - v - keptSum(free) < free.length) {
    // Mọi dạng khác đã cố định: chỉ dạng liền kề (sau, hoặc trước nếu là dạng cuối) nhận phần chênh lệch
    const nb = i + 1 < n ? i + 1 : i - 1;
    free = groups[nb].count + groups[i].count - v >= 1 ? [nb] : others;
  }
  const rest = total - v - keptSum(free);
  const base = Math.floor(rest / free.length);
  return groups.map((g, k) => {
    if (k === i) return { ...g, count: v, fixed: true };
    const at = free.indexOf(k);
    if (at < 0) return g;
    return { ...g, count: base + (at < rest % free.length ? 1 : 0), fixed: free === others ? false : g.fixed };
  });
}

/** Ô số câu: gõ đến đâu áp dụng đến đó (số hợp lệ), rời ô thì hiện lại số thật. */
function CountInput({ value, onValue, label, fixed }: { value: number; onValue: (n: number) => void; label: string; fixed?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      aria-label={label}
      type="number"
      min={1}
      max={MAX_QUESTIONS}
      value={draft ?? String(value)}
      title={fixed ? 'Đã cố định số câu — sửa dạng khác thì dạng này giữ nguyên' : undefined}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = Number(e.target.value);
        if (Number.isInteger(n) && n >= 1) onValue(n);
      }}
      onBlur={() => setDraft(null)}
      className={cn('h-8 text-[13px]', fixed && 'border-grape-600 font-semibold text-grape-600')}
    />
  );
}

export function PlanBuilder({ onInsert }: { onInsert: (text: string) => void }) {
  const [groups, setGroups] = useState<Group[]>(() => resplit([{ name: defaultName(0), type: 'SHORT_ANSWER', count: 20 }], 20, 4));
  const [lang, setLang] = useState<SampleLang>('vi');
  const [topic, setTopic] = useState('');
  const [view, setView] = useState<View>('sample');
  const [notes] = useNotesPref();
  const total = groups.reduce((t, g) => t + g.count, 0);
  const single = groups.length === 1;
  // Ô tổng số câu: gõ đến đâu chia đều đến đó; số nhỏ hơn số dạng (vd đang gõ "1" của "12") chờ rời ô mới giảm số dạng
  const [totalDraft, setTotalDraft] = useState<string | null>(null);
  const draftN = totalDraft === null ? total : Number(totalDraft);
  const onTotal = (v: string) => {
    setTotalDraft(v);
    const n = Number(v);
    if (Number.isInteger(n) && n >= groups.length && n <= MAX_QUESTIONS) setGroups(resplit(groups, n, groups.length));
  };
  const commitTotal = () => {
    const n = Number(totalDraft);
    if (totalDraft !== null && Number.isInteger(n) && n >= 1 && n < groups.length) setGroups(resplit(groups, n, n));
    setTotalDraft(null);
  };
  const anyFixed = groups.some((g) => g.fixed);

  const { sample, skeleton, prompt } = useMemo(() => {
    const blocks: ExamBlock[] = groups.map((g, i) => ({
      // Một dạng duy nhất không cần tiêu đề phần
      section: single && isGeneric(g, i) ? '' : g.name.trim() || defaultName(i),
      type: g.type,
      count: g.count,
      points: 1,
    }));
    const qs = buildExamQuestions(blocks);
    const runs = sectionRuns(qs);
    const head = (s: number) => (qs[s].section ? `[Phần] ${qs[s].section}\n` : '');
    const sampleText = runs.map(([s, e]) => head(s) + sectionExample(qs.slice(s, e + 1), s + 1, lang)).join('\n\n');
    return {
      sample: addNoteSamples(sampleText, notes, lang),
      skeleton: addNoteSamples(skeletonText(qs, { lang }), notes, lang),
      prompt: examAiPrompt(qs, { topic, notes, lang, nameSections: !single && groups.some(isGeneric) }),
    };
  }, [groups, lang, notes, topic, single]);

  const setGroup = (i: number, patch: Partial<Group>) => setGroups(groups.map((g, k) => (k === i ? { ...g, ...patch } : g)));
  const text = view === 'sample' ? sample : view === 'skeleton' ? skeleton : prompt;
  const ranges = groups.map((g, i) => {
    const from = groups.slice(0, i).reduce((t, x) => t + x.count, 0) + 1;
    return g.count > 1 ? `Câu ${from}–${from + g.count - 1}` : `Câu ${from}`;
  });

  return (
    <section className="rounded-sm border border-grape-600/25 bg-grape-100/40 p-3">
      <div className="flex items-center gap-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-grape-600 text-white">
          <Layers aria-hidden className="size-4" />
        </span>
        <h3 className="min-w-0 font-serif text-[15px] font-semibold text-navy-900">Tự tạo mẫu theo ý: số câu, dạng bài, khung chú thích</h3>
      </div>
      <p className="mt-1 text-[12.5px] leading-5 text-muted">
        Ví dụ 20 câu trả lời ngắn chia 4 dạng: mỗi dạng 5 câu, mở bằng <code className="rounded-xs bg-white px-1">[Phần] Dạng 1: …</code> và một khung{' '}
        <code className="rounded-xs bg-white px-1">[Chú thích]</code> riêng (kiến thức, công thức, ví dụ của dạng đó).
      </p>

      {/* Chia nhanh */}
      <div className="mt-2.5 flex flex-wrap items-end gap-2">
        <label className="text-[12.5px] font-medium text-navy-800">
          Dạng câu (cả đề)
          <select
            className="mt-1 block h-9 rounded-xs border border-ivory-300 bg-white px-2 text-[13px]"
            value={groups.every((g) => g.type === groups[0].type) ? groups[0].type : ''}
            onChange={(e) => e.target.value && setGroups(groups.map((g) => ({ ...g, type: e.target.value as AssessmentQuestionType })))}
          >
            {!groups.every((g) => g.type === groups[0].type) && <option value="">Nhiều dạng</option>}
            {QUESTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {QUESTION_TYPE_INFO[t].name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[12.5px] font-medium text-navy-800">
          Tổng số câu
          <Input
            type="number"
            min={1}
            max={MAX_QUESTIONS}
            value={totalDraft ?? String(total)}
            onChange={(e) => onTotal(e.target.value)}
            onBlur={commitTotal}
            onKeyDown={(e) => e.key === 'Enter' && commitTotal()}
            className="mt-1 h-9 w-24 text-[13px]"
          />
        </label>
        <div className="text-[12.5px] font-medium text-navy-800">
          Chia thành
          <div className="mt-1 flex h-9 items-center rounded-xs border border-ivory-300 bg-white">
            <button type="button" aria-label="Bớt một dạng bài" disabled={single} onClick={() => setGroups(resplit(groups, total, groups.length - 1))} className="grid h-full w-8 place-items-center text-navy-800 hover:bg-ivory-100 disabled:opacity-30">
              <Minus aria-hidden className="size-3.5" />
            </button>
            <span className="min-w-[64px] text-center text-[13px]" aria-live="polite">
              {groups.length} dạng
            </span>
            <button type="button" aria-label="Thêm một dạng bài" disabled={groups.length >= Math.min(MAX_GROUPS, total)} onClick={() => setGroups(resplit(groups, total, groups.length + 1))} className="grid h-full w-8 place-items-center text-navy-800 hover:bg-ivory-100 disabled:opacity-30">
              <Plus aria-hidden className="size-3.5" />
            </button>
          </div>
        </div>
        <span className="min-w-0 flex-1 basis-56 pb-1 text-[12px] leading-4 text-muted">
          {totalDraft !== null && Number.isInteger(draftN) && draftN >= 1 && draftN < groups.length ? (
            <span className="text-coral-600">
              {draftN} câu ít hơn {groups.length} dạng — rời ô sẽ giảm còn {draftN} dạng.
            </span>
          ) : (
            <>Sửa số câu một dạng: tổng giữ nguyên, các dạng khác tự chia lại{anyFixed ? ' (dạng đã sửa được giữ cố định)' : ''}.</>
          )}
        </span>
        {anyFixed && (
          <Button size="sm" variant="ghost" className="h-9" onClick={() => setGroups(resplit(groups, total, groups.length))}>
            Chia đều lại
          </Button>
        )}
      </div>

      {/* Từng dạng bài */}
      <ol className="mt-2.5 space-y-1.5">
        {groups.map((g, i) => (
          <li key={i} className="flex flex-wrap items-center gap-1.5 rounded-xs border border-ivory-200 bg-white p-1.5">
            <span className="w-[92px] shrink-0 truncate rounded-full bg-grape-100 px-2 py-0.5 text-center text-[11.5px] font-semibold text-grape-600" title={ranges[i]}>
              {ranges[i]}
            </span>
            <Input
              aria-label={`Tên dạng ${i + 1}`}
              value={g.name}
              maxLength={120}
              placeholder={defaultName(i)}
              onChange={(e) => setGroup(i, { name: e.target.value })}
              className="h-8 min-w-0 flex-1 basis-40 text-[13px]"
            />
            <select aria-label={`Dạng câu của dạng ${i + 1}`} className="h-8 min-w-0 rounded-xs border border-ivory-300 bg-white px-1.5 text-[12.5px]" value={g.type} onChange={(e) => setGroup(i, { type: e.target.value as AssessmentQuestionType })}>
              {QUESTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {QUESTION_TYPE_INFO[t].name}
                </option>
              ))}
            </select>
            <span className="flex shrink-0 items-center gap-1">
              <span className="block w-16">
                <CountInput label={`Số câu của dạng ${i + 1}`} value={g.count} fixed={g.fixed && !single} onValue={(n) => setGroups((cur) => setCount(cur, i, n))} />
              </span>
              <span className="text-[12px] text-muted">câu</span>
            </span>
            <button
              type="button"
              aria-label={`Xoá dạng ${i + 1}`}
              disabled={single}
              onClick={() => setGroups(resplit(groups.filter((_, k) => k !== i), total, groups.length - 1))}
              className="grid size-8 place-items-center rounded-xs text-muted hover:bg-coral-100 hover:text-coral-600 disabled:opacity-30"
            >
              <Trash2 aria-hidden className="size-4" />
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        {groups.length < MAX_GROUPS && (
          <Button size="sm" variant="ghost" disabled={groups.length >= total} onClick={() => setGroups(resplit(groups, total, groups.length + 1))}>
            <Plus aria-hidden className="size-4" /> Thêm dạng bài
          </Button>
        )}
        <span className="text-[12px] text-muted">
          {groups.some(isGeneric) && !single ? 'Dạng để tên “Dạng 1, 2…”: AI tự đặt tên theo chủ đề. Tên dạng in thành tiêu đề phần trên đề.' : 'Tên dạng in thành tiêu đề phần trên đề.'}
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Ngôn ngữ câu hỏi">
        <span className="text-[12.5px] font-medium text-navy-800">Ngôn ngữ câu hỏi:</span>
        {LANGS.map((l) => (
          <button
            key={l.v}
            type="button"
            role="radio"
            aria-checked={lang === l.v}
            onClick={() => setLang(l.v)}
            className={cn(
              'h-7 rounded-full border px-2.5 text-[12px] font-semibold transition-colors',
              lang === l.v ? 'border-navy-800 bg-navy-800 text-white' : 'border-ivory-300 bg-white text-navy-800 hover:bg-ivory-100',
            )}
          >
            {l.label}
          </button>
        ))}
      </div>
      <NotesPicker
        className="mt-2"
        labels={{ section: 'Mỗi dạng bài' }}
        hints={{
          section: `Mỗi dạng bài có một khung [Chú thích] ngay trên câu đầu của dạng (${ranges.map((r) => r.replace(/–.*/, '')).join(', ')}) — in thành khung viền riêng cho từng dạng.`,
        }}
      />
      <label className="mt-2 block text-[12.5px] font-medium text-navy-800">
        Chủ đề / phạm vi kiến thức (cho prompt AI)
        <Input value={topic} maxLength={300} onChange={(e) => setTopic(e.target.value)} placeholder="Vd: HSK 2 – bài 1 đến bài 5; hoặc: Chương 2 – Phân số" className="mt-1 h-9 text-[13px]" />
      </label>

      <div className="mt-3 flex flex-wrap items-center gap-1 border-b border-ivory-300" role="tablist">
        {VIEWS.map((v) => (
          <button
            key={v.v}
            type="button"
            role="tab"
            aria-selected={view === v.v}
            onClick={() => setView(v.v)}
            className={cn('-mb-px border-b-2 px-2.5 py-1.5 text-[12.5px] font-semibold', view === v.v ? 'border-grape-600 text-grape-600' : 'border-transparent text-muted hover:text-navy-800')}
          >
            {v.v === 'skeleton' ? `Khung đủ ${total} câu` : v.label}
          </button>
        ))}
      </div>
      <pre className="mt-2 max-h-[38vh] overflow-auto whitespace-pre-wrap break-words rounded-xs border border-ivory-200 bg-white p-2.5 font-mono text-[12px] leading-5 text-ink">{text}</pre>
      <div className="mt-2 flex flex-wrap gap-2">
        {view === 'prompt' ? (
          <Button size="sm" onClick={() => copyPrompt(prompt)}>
            <Copy aria-hidden className="size-4" /> Chép prompt cho AI
          </Button>
        ) : (
          <Button size="sm" variant="secondary" onClick={() => onInsert(text)}>
            <ClipboardPaste aria-hidden className="size-4" /> {view === 'sample' ? 'Chèn mẫu vào ô dán' : `Chèn khung ${total} câu vào ô dán`}
          </Button>
        )}
        {view !== 'prompt' && (
          <Button size="sm" variant="ghost" onClick={() => setView('prompt')}>
            Xem prompt AI cho cấu trúc này
          </Button>
        )}
      </div>
    </section>
  );
}

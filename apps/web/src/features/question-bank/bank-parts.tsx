'use client';

import { useId, useMemo, useState } from 'react';
import { Check, Library, Search, Tag, X } from 'lucide-react';
import { toast } from 'sonner';
import { BANK_LEVEL_INFO, BANK_LEVELS, BANK_NO_TOPIC, difficultyNote, LIB_GRADES, LIB_LESSONS, QUESTION_TYPE_INFO, QUESTION_TYPES, type AssessmentQuestion, type AssessmentQuestionType, type BankLevel } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { Pagination } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { QImg, QuestionPrompt } from '@/features/assignments/question-image';
import { errMsg } from '@/features/assignments/shared-ui';
import { cn } from '@/lib/cn';
import { shortDate } from '@/lib/format';
import { useAddToBank, useBank, useBankFacets, useTakeFromBank, type BankFacets, type BankItem, type BankMeta, type BankQuery } from './api';

export const LEVEL_STYLE: Record<BankLevel, { chip: string; bar: string }> = {
  NB: { chip: 'bg-leaf-100 text-leaf-600 border-leaf-600/25', bar: 'bg-leaf-600' },
  TH: { chip: 'bg-sky-100 text-sky-600 border-sky-600/25', bar: 'bg-sky-600' },
  VD: { chip: 'bg-amber-100 text-amber-600 border-amber-600/25', bar: 'bg-amber-600' },
  VDC: { chip: 'bg-coral-100 text-coral-600 border-coral-600/25', bar: 'bg-coral-600' },
};

export function LevelBadge({ level }: { level: BankLevel }) {
  return (
    <span title={BANK_LEVEL_INFO[level].hint} className={cn('inline-flex items-center whitespace-nowrap rounded-xs border px-1.5 py-px text-[12px] font-semibold leading-5', LEVEL_STYLE[level].chip)}>
      {BANK_LEVEL_INFO[level].name}
    </span>
  );
}

const L = (i: number) => String.fromCharCode(65 + i);

/** Nội dung câu kèm đáp án (cho giáo viên). */
export function QuestionWithKey({ q }: { q: AssessmentQuestion }) {
  return (
    <div className="min-w-0 text-[14.5px]">
      {q.intro && <p className="mb-2 line-clamp-4 whitespace-pre-wrap rounded-xs bg-ivory-100 px-3 py-2 text-[13px] text-muted">{q.intro}</p>}
      <QuestionPrompt q={q} className="mb-2" />
      {(q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') && (
        <ul className="grid gap-1 sm:grid-cols-2">
          {q.options.map((o, i) => {
            const ok = q.type === 'SINGLE_CHOICE' ? q.answer === i : q.answers.includes(i);
            return (
              <li key={i} className={cn('flex min-w-0 items-start gap-1.5 rounded-xs px-2 py-1 text-[13.5px]', ok ? 'bg-positive-soft font-medium text-positive' : 'text-ink')}>
                <b className="shrink-0">{L(i)}.</b>
                <span className="min-w-0 flex-1 break-words">
                  {o}
                  {q.optionImages?.[i] && <QImg id={q.optionImages[i]!} className="mt-1 max-h-24 w-auto" alt={`Hình phương án ${L(i)}`} />}
                </span>
                {ok && <Check aria-label="Đáp án đúng" className="mt-0.5 size-4 shrink-0" />}
              </li>
            );
          })}
        </ul>
      )}
      {q.type === 'TRUE_FALSE' && (
        <ul className="space-y-1 text-[13.5px]">
          {q.statements.map((s, i) => (
            <li key={i} className="flex gap-2">
              <span className="min-w-0 flex-1 break-words">
                <b>{String.fromCharCode(97 + i)})</b> {s.text}
              </span>
              <span className={cn('shrink-0 font-semibold', s.answer ? 'text-positive' : 'text-critical')}>{s.answer ? 'Đúng' : 'Sai'}</span>
            </li>
          ))}
        </ul>
      )}
      {q.type === 'FILL_BLANK' && <p className="whitespace-pre-wrap break-words rounded-xs bg-ivory-100 px-3 py-2 text-[13.5px] leading-6">{q.text}</p>}
      {q.type === 'SHORT_ANSWER' && <p className="text-[13.5px] text-positive">Đáp án: {q.accepted.join(' / ')}</p>}
      {q.type === 'ESSAY' && q.guide && <p className="whitespace-pre-wrap text-[13px] text-muted">Hướng dẫn chấm: {q.guide}</p>}
      {q.explain && <p className="mt-1.5 text-[13px] text-muted">Giải thích: {q.explain}</p>}
    </div>
  );
}

export function BankItemMeta({ it, onTag }: { it: BankItem; onTag?: (t: string) => void }) {
  const d = difficultyNote(it.rate, it.seen);
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
      <LevelBadge level={it.level} />
      <Badge>{QUESTION_TYPE_INFO[it.type].short}</Badge>
      {it.gradeLevel && <Badge tone="navy">Khối {it.gradeLevel}</Badge>}
      <span className="min-w-0 max-w-full truncate">{it.topic ?? <i>{BANK_NO_TOPIC}</i>}</span>
      {it.tags.map((t) =>
        onTag ? (
          <button key={t} type="button" onClick={() => onTag(t)} className="rounded-full bg-grape-100 px-2 text-[12px] leading-5 text-grape-600 hover:underline">
            #{t}
          </button>
        ) : (
          <span key={t} className="rounded-full bg-grape-100 px-2 text-[12px] leading-5 text-grape-600">
            #{t}
          </span>
        ),
      )}
      <span title={it.lastUsedAt ? `Lần gần nhất: ${shortDate(it.lastUsedAt)}` : undefined}>· {it.usedCount ? `đã dùng ${it.usedCount} lần` : 'chưa dùng'}</span>
      {it.seen > 0 && (
        <span className={cn(d.tone === 'critical' ? 'text-critical' : d.tone === 'warning' ? 'text-warning' : d.tone === 'positive' ? 'text-positive' : '')} title={`Trung bình học sinh đạt ${it.rate}% số điểm của câu, tính trên ${it.seen} lượt làm đầu tiên`}>
          · đạt {it.rate}% ({d.label.toLowerCase()})
        </span>
      )}
    </div>
  );
}

/** Tên chủ đề gợi ý: chủ đề đang dùng trong ngân hàng, rồi tên bài trong chương trình Tin học của khối. */
export function topicSuggestions(facets: BankFacets | undefined, grade: number | null | undefined): string[] {
  const mine = (facets?.cells ?? []).filter((c) => c.topic && (!grade || c.gradeLevel === grade || c.gradeLevel === null)).map((c) => c.topic!);
  const lessons = grade ? LIB_LESSONS.filter((l) => l.grade === grade).map((l) => (l.no ? `Bài ${l.no}. ${l.title}` : l.title)) : [];
  return [...new Set([...mine, ...lessons])];
}

export const splitTags = (s: string) => [...new Set(s.split(',').map((t) => t.replace(/^#/, '').replace(/\s+/g, ' ').trim()).filter(Boolean))].slice(0, 10);

export interface MetaValue {
  level: BankLevel | '';
  gradeLevel: string;
  topic: string;
  subject: string;
  tags: string;
}
export const emptyMeta: MetaValue = { level: 'TH', gradeLevel: '', topic: '', subject: 'Tin học', tags: '' };
export const metaBody = (v: MetaValue): BankMeta => ({
  level: v.level || undefined,
  gradeLevel: v.gradeLevel ? Number(v.gradeLevel) : null,
  topic: v.topic.trim() || null,
  subject: v.subject.trim() || 'Tin học',
  tags: splitTags(v.tags),
});

export function MetaFields({ value, onChange, facets }: { value: MetaValue; onChange: (v: MetaValue) => void; facets?: BankFacets }) {
  const id = useId();
  const topics = useMemo(() => topicSuggestions(facets, Number(value.gradeLevel) || null), [facets, value.gradeLevel]);
  const subjects = [...new Set(['Tin học', ...(facets?.cells ?? []).map((c) => c.subject)])];
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium">Mức độ nhận thức</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {BANK_LEVELS.map((l) => (
            <label key={l} className={cn('flex cursor-pointer gap-2 rounded-xs border px-3 py-2 text-[13.5px]', value.level === l ? 'border-navy-700 bg-navy-100' : 'border-ivory-300 bg-white')}>
              <input type="radio" name={`${id}-lv`} className="mt-0.5 accent-navy-700" checked={value.level === l} onChange={() => onChange({ ...value, level: l })} />
              <span>
                <b className="font-medium">{BANK_LEVEL_INFO[l].name}</b>
                <span className="block text-[12px] text-muted">{BANK_LEVEL_INFO[l].hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Khối lớp">
          {(p) => (
            <Select {...p} value={value.gradeLevel} onChange={(e) => onChange({ ...value, gradeLevel: e.target.value })}>
              <option value="">Không phân khối</option>
              {LIB_GRADES.map((g) => (
                <option key={g} value={g}>
                  Khối {g}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Môn học">
          {(p) => (
            <>
              <Input {...p} list={`${id}-sj`} value={value.subject} maxLength={60} onChange={(e) => onChange({ ...value, subject: e.target.value })} />
              <datalist id={`${id}-sj`}>
                {subjects.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </>
          )}
        </Field>
      </div>
      <Field label="Chủ đề / bài học" hint={value.gradeLevel ? 'Chọn trong danh sách gợi ý hoặc gõ tên mới.' : 'Chọn khối lớp để có gợi ý tên bài theo chương trình.'}>
        {(p) => (
          <>
            <Input {...p} list={`${id}-tp`} value={value.topic} maxLength={120} placeholder="Ví dụ: Bài 3. Biến và lệnh gán" onChange={(e) => onChange({ ...value, topic: e.target.value })} />
            <datalist id={`${id}-tp`}>
              {topics.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </>
        )}
      </Field>
      <Field label="Thẻ" hint="Cách nhau bằng dấu phẩy, ví dụ: ôn học kỳ 1, học sinh giỏi">
        {(p) => <Input {...p} value={value.tags} maxLength={300} onChange={(e) => onChange({ ...value, tags: e.target.value })} />}
      </Field>
    </div>
  );
}

export function addedMessage(r: { added: number; duplicates: number; drafts: number }) {
  const extra = [r.duplicates && `bỏ qua ${r.duplicates} câu đã có sẵn`, r.drafts && `${r.drafts} câu khung chưa soạn không được thêm`].filter(Boolean).join('; ');
  if (r.added) toast.success(`Đã thêm ${r.added} câu vào ngân hàng`, { description: extra ? `${extra[0].toUpperCase()}${extra.slice(1)}.` : undefined });
  else toast.info('Không có câu mới nào được thêm', { description: extra ? `${extra[0].toUpperCase()}${extra.slice(1)}.` : undefined });
}

/** Lưu câu từ một đề hoặc từ file vào ngân hàng: chọn câu, đặt phân loại chung. */
export function SaveToBankDialog({ open, onClose, questions, source, initial }: { open: boolean; onClose: () => void; questions: AssessmentQuestion[]; source?: string; initial?: Partial<MetaValue> }) {
  return (
    <Dialog open={open} onClose={onClose} size="lg" title="Lưu câu hỏi vào ngân hàng" description="Phân loại dưới đây áp dụng cho mọi câu được chọn; từng câu có thể chỉnh lại sau trong ngân hàng. Câu trùng nội dung được tự động bỏ qua.">
      <SaveToBankForm questions={questions} source={source} initial={initial} onClose={onClose} />
    </Dialog>
  );
}

function SaveToBankForm({ questions, source, initial, onClose }: { questions: AssessmentQuestion[]; source?: string; initial?: Partial<MetaValue>; onClose: () => void }) {
  const add = useAddToBank();
  const facets = useBankFacets();
  const ready = questions.filter((q) => !q.draft);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [meta, setMeta] = useState<MetaValue>({ ...emptyMeta, ...initial });
  const chosen = ready.filter((q) => !off.has(q.id));
  if (!ready.length) return <EmptyState icon={<Library aria-hidden />} title="Chưa có câu nào đã soạn nội dung" description="Các câu khung (✎) cần được soạn trước khi đưa vào ngân hàng." />;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="min-w-0">
        <div className="mb-2 flex items-center gap-2 text-[13px]">
          <b className="font-medium">
            Đã chọn {chosen.length}/{ready.length} câu
          </b>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setOff(chosen.length ? new Set(ready.map((q) => q.id)) : new Set())}>
            {chosen.length ? 'Bỏ chọn hết' : 'Chọn hết'}
          </Button>
        </div>
        <ul className="max-h-[46vh] divide-y divide-ivory-200 overflow-y-auto rounded-sm border border-ivory-300 bg-white">
          {ready.map((q) => (
            <li key={q.id}>
              <label className="flex cursor-pointer items-start gap-2.5 px-3 py-2.5 hover:bg-ivory-100">
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0 accent-navy-700"
                  checked={!off.has(q.id)}
                  onChange={() =>
                    setOff((s) => {
                      const n = new Set(s);
                      if (!n.delete(q.id)) n.add(q.id);
                      return n;
                    })
                  }
                />
                <span className="min-w-0">
                  <span className="line-clamp-2 break-words text-[13.5px]">{q.prompt || (q.type === 'FILL_BLANK' ? q.text : 'Câu có hình')}</span>
                  <span className="text-[12px] text-subtle">{QUESTION_TYPE_INFO[q.type].short}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            addedMessage(await add.mutateAsync({ questions: chosen, source, ...metaBody(meta) }));
            onClose();
          } catch (err) {
            toast.error(errMsg(err, 'Không lưu được vào ngân hàng'));
          }
        }}
      >
        <MetaFields value={meta} onChange={setMeta} facets={facets.data} />
        <Button type="submit" className="mt-5 w-full" disabled={!chosen.length} loading={add.isPending}>
          Lưu {chosen.length} câu vào ngân hàng
        </Button>
      </form>
    </div>
  );
}

/** Bộ lọc dùng chung cho trang ngân hàng và hộp chọn câu. */
export function BankFilters({ q, onChange, facets }: { q: BankQuery; onChange: (q: BankQuery) => void; facets?: BankFacets }) {
  const cells = facets?.cells ?? [];
  const grades = [...new Set(cells.map((c) => c.gradeLevel).filter((g): g is number => g !== null))].sort((a, b) => a - b);
  const subjects = [...new Set(cells.map((c) => c.subject))];
  const scope = cells.filter((c) => (!q.gradeLevel || c.gradeLevel === q.gradeLevel) && (!q.subject || c.subject === q.subject));
  const topics = new Map<string, number>();
  for (const c of scope) topics.set(c.topic ?? '-', (topics.get(c.topic ?? '-') ?? 0) + c.count);
  const set = (p: Partial<BankQuery>) => onChange({ ...q, ...p, page: 1 });
  const active = !!(q.search || q.type || q.level || q.gradeLevel || q.topic || q.tag || q.subject);
  return (
    <div className="space-y-2.5">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2 lg:col-span-4">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-3 size-4 text-subtle" />
          <Input aria-label="Tìm trong nội dung câu hỏi" placeholder="Tìm trong nội dung câu hỏi…" className="pl-9" maxLength={100} value={q.search ?? ''} onChange={(e) => set({ search: e.target.value || undefined })} />
        </div>
        <Select aria-label="Khối lớp" value={q.gradeLevel ?? ''} onChange={(e) => set({ gradeLevel: Number(e.target.value) || undefined, topic: undefined })}>
          <option value="">Mọi khối</option>
          {grades.map((g) => (
            <option key={g} value={g}>
              Khối {g}
            </option>
          ))}
        </Select>
        <Select aria-label="Chủ đề" value={q.topic ?? ''} onChange={(e) => set({ topic: e.target.value || undefined })}>
          <option value="">Mọi chủ đề</option>
          {[...topics].map(([t, n]) => (
            <option key={t} value={t}>
              {t === '-' ? BANK_NO_TOPIC : t} ({n})
            </option>
          ))}
        </Select>
        <Select aria-label="Mức độ" value={q.level ?? ''} onChange={(e) => set({ level: (e.target.value as BankLevel) || undefined })}>
          <option value="">Mọi mức độ</option>
          {BANK_LEVELS.map((l) => (
            <option key={l} value={l}>
              {BANK_LEVEL_INFO[l].name}
            </option>
          ))}
        </Select>
        <Select aria-label="Dạng câu" value={q.type ?? ''} onChange={(e) => set({ type: (e.target.value as AssessmentQuestionType) || undefined })}>
          <option value="">Mọi dạng câu</option>
          {QUESTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {QUESTION_TYPE_INFO[t].short}
            </option>
          ))}
        </Select>
        {subjects.length > 1 && (
          <Select aria-label="Môn học" value={q.subject ?? ''} onChange={(e) => set({ subject: e.target.value || undefined, topic: undefined })}>
            <option value="">Mọi môn</option>
            {subjects.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        )}
      </div>
      {(active || !!facets?.tags.length) && (
        <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
          {!!facets?.tags.length && <Tag aria-hidden className="size-3.5 text-subtle" />}
          {facets?.tags.slice(0, 12).map((t) => (
            <button
              key={t.tag}
              type="button"
              aria-pressed={q.tag === t.tag}
              onClick={() => set({ tag: q.tag === t.tag ? undefined : t.tag })}
              className={cn('rounded-full px-2.5 py-0.5', q.tag === t.tag ? 'bg-grape-600 text-white' : 'bg-grape-100 text-grape-600 hover:underline')}
            >
              #{t.tag} {t.count}
            </button>
          ))}
          {active && (
            <button type="button" onClick={() => onChange({ sort: q.sort, pageSize: q.pageSize, page: 1 })} className="inline-flex items-center gap-1 rounded-full border border-ivory-300 bg-white px-2.5 py-0.5 text-muted hover:text-ink">
              <X aria-hidden className="size-3.5" /> Bỏ lọc
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Hộp chọn câu trong ngân hàng để chèn vào đề đang soạn. */
export function BankPickerDialog({ open, onClose, onPick, usedIds }: { open: boolean; onClose: () => void; onPick: (qs: AssessmentQuestion[]) => void; usedIds: Set<string> }) {
  return (
    <Dialog open={open} onClose={onClose} size="xl" title="Lấy câu từ ngân hàng" description="Câu được chép vào đề; sửa trong đề không làm thay đổi câu gốc trong ngân hàng.">
      <BankPicker onClose={onClose} onPick={onPick} usedIds={usedIds} />
    </Dialog>
  );
}

function BankPicker({ onClose, onPick, usedIds }: { onClose: () => void; onPick: (qs: AssessmentQuestion[]) => void; usedIds: Set<string> }) {
  const [q, setQ] = useState<BankQuery>({ sort: 'unused', page: 1, pageSize: 20 });
  const list = useBank(q);
  const facets = useBankFacets();
  const take = useTakeFromBank();
  const [sel, setSel] = useState<string[]>([]);
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return (
    <div className="space-y-4">
      <BankFilters q={q} onChange={setQ} facets={facets.data} />
      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : list.isPending ? (
        <ListSkeleton rows={4} />
      ) : list.data.items.length === 0 ? (
        <EmptyState icon={<Library aria-hidden />} title="Không có câu phù hợp" description="Đổi bộ lọc, hoặc thêm câu ở trang Ngân hàng câu hỏi." />
      ) : (
        <ul className="space-y-2">
          {list.data.items.map((it) => {
            const used = usedIds.has(it.id);
            const on = sel.includes(it.id);
            return (
              <li key={it.id}>
                <label className={cn('flex gap-3 rounded-sm border bg-white p-3', used ? 'opacity-60' : 'cursor-pointer', on ? 'border-navy-700 ring-1 ring-navy-700' : 'border-ivory-300')}>
                  <input type="checkbox" className="mt-1 size-4 shrink-0 accent-navy-700" disabled={used} checked={on} onChange={() => toggle(it.id)} aria-label={`Chọn câu: ${it.question.prompt.slice(0, 80)}`} />
                  <div className="min-w-0 flex-1 space-y-2">
                    <QuestionWithKey q={it.question} />
                    <BankItemMeta it={it} />
                    {used && <p className="text-[12.5px] text-warning">Câu này đã có trong đề</p>}
                  </div>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {list.data && <Pagination {...list.data.meta} onChange={(page) => setQ({ ...q, page })} />}
      <div className="sticky -bottom-5 -mx-6 flex flex-wrap items-center gap-2 border-t border-ivory-300 bg-ivory-50 px-6 py-3">
        <span className="text-[13px] text-muted">Đã chọn {sel.length} câu</span>
        {sel.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setSel([])}>
            Bỏ chọn
          </Button>
        )}
        <Button
          className="ml-auto"
          disabled={!sel.length}
          loading={take.isPending}
          onClick={async () => {
            try {
              onPick(await take.mutateAsync(sel));
              onClose();
            } catch (e) {
              toast.error(errMsg(e, 'Không lấy được câu hỏi'));
            }
          }}
        >
          Chèn {sel.length || ''} câu vào đề
        </Button>
      </div>
    </div>
  );
}

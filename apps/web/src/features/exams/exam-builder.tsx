'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpenCheck, Headphones, Info, Laptop, ClipboardPen, Plus, Sparkles, Trash2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  ASSESSMENT_KIND_LABELS,
  ASSESSMENT_KINDS,
  blockCount,
  buildExamQuestions,
  examAiPrompt,
  examBlueprint,
  fillDrafts,
  findExamTemplate,
  parseAssessmentText,
  MAX_QUESTIONS,
  QUESTION_TYPE_INFO,
  QUESTION_TYPES,
  type AssessmentKind,
  type AssessmentQuestionType,
  type AssignmentMode,
  type ExamBlock,
  type ExamTemplate,
  type PaperLayout,
} from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { EmptyState } from '@/components/ui/states';
import { useCreateAssignment } from '@/features/assignments/api';
import { errMsg } from '@/features/assignments/shared-ui';
import { cn } from '@/lib/cn';
import { AiPromptPanel } from './ai-prompt';
import { CategoryIcon, fmtPts, SEGMENT, StructureBar, TINT } from './exam-ui';

interface EBlock extends ExamBlock {
  uid: string;
}

let uidSeq = 0;
const uid = () => `b${++uidSeq}`;
const OTHER = '__other__';
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const isChoice = (t: AssessmentQuestionType) => t === 'SINGLE_CHOICE' || t === 'MULTIPLE_CHOICE';
const LISTENING = /listening|nghe|听力|듣기/i;

function defaultTitle(t: ExamTemplate, subject: string) {
  return t.subjects ? `Đề ${subject} – ${t.badge}` : `Đề ${t.name}`;
}

/** Các dãy khối liền nhau cùng tên phần. */
function sectionRuns(blocks: EBlock[]) {
  const runs: { section: string; items: EBlock[] }[] = [];
  for (const b of blocks) {
    const last = runs[runs.length - 1];
    if (last && last.section === b.section) last.items.push(b);
    else runs.push({ section: b.section, items: [b] });
  }
  return runs;
}

function NumberBox({
  value,
  onChange,
  min,
  max,
  step = 1,
  label,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  label: string;
  className?: string;
}) {
  return (
    <input
      type="number"
      aria-label={label}
      title={label}
      min={min}
      max={max}
      step={step}
      value={Number.isFinite(value) ? value : ''}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (e.target.value !== '' && Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
      }}
      className={cn('h-8 w-16 rounded-xs border border-ivory-300 bg-white px-2 text-right text-[13px] tabular focus:border-navy-700 focus:outline-none', className)}
    />
  );
}

function BlockRow({
  b,
  sectionTotal,
  onChange,
  onRemove,
  canRemove,
}: {
  b: EBlock;
  sectionTotal: number | undefined;
  onChange: (b: EBlock) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const set = (patch: Partial<EBlock>) => onChange({ ...b, ...patch });
  const n = blockCount(b);
  const uniform = !!b.groups?.length && b.groups.every((g) => g === b.groups![0]);
  return (
    <li className="rounded-xs border border-ivory-200 bg-ivory-50/60 p-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <select
          aria-label="Dạng câu"
          value={b.type}
          onChange={(e) => {
            const type = e.target.value as AssessmentQuestionType;
            set({ type, ...(isChoice(type) ? {} : { fixedOptions: undefined, letters: undefined, options: undefined }) });
          }}
          className="h-8 min-w-0 max-w-full rounded-xs border border-ivory-300 bg-white px-2 text-[13px] font-medium"
        >
          {QUESTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {QUESTION_TYPE_INFO[t].name}
            </option>
          ))}
        </select>

        {b.groups?.length ? (
          uniform ? (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
              <NumberBox
                label="Số bài đọc / đoạn hội thoại"
                value={b.groups.length}
                min={1}
                max={30}
                onChange={(k) => set({ groups: Array(k).fill(b.groups![0]), count: k * b.groups![0] })}
              />
              bài × {b.groups[0]} câu = <b className="tabular text-ink">{n}</b> câu
            </span>
          ) : (
            <span className="text-[13px] text-muted" title={`Số câu từng bài: ${b.groups.join(', ')}`}>
              <b className="tabular text-ink">{n}</b> câu · {b.groups.length} bài ({b.groups.join('–')})
            </span>
          )
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
            <NumberBox label="Số câu" value={b.count} min={1} max={100} onChange={(count) => set({ count, points: Array.isArray(b.points) ? b.points[0] : b.points })} /> câu
          </span>
        )}

        {sectionTotal !== undefined ? (
          <span className="text-[12.5px] text-subtle">điểm chia đều trong phần</span>
        ) : Array.isArray(b.points) ? (
          <span className="text-[13px] text-muted">
            điểm: <b className="tabular text-ink">{b.points.map(fmtPts).join(' – ')}</b>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
            <NumberBox label="Điểm mỗi câu" value={b.points} min={0.05} max={100} step={0.05} onChange={(points) => set({ points })} className="w-[72px]" /> điểm/câu
          </span>
        )}

        {isChoice(b.type) && !b.fixedOptions && (
          <label className="inline-flex items-center gap-1.5 text-[13px] text-muted">
            <select
              aria-label="Số phương án"
              value={b.options ?? 4}
              onChange={(e) => set({ options: Number(e.target.value) })}
              className="h-8 rounded-xs border border-ivory-300 bg-white px-1.5 text-[13px]"
            >
              {[2, 3, 4, 5, 6, 7, 8].map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
            phương án
          </label>
        )}
        {isChoice(b.type) && b.fixedOptions && (
          <span className="rounded-full bg-white px-2 py-0.5 text-[12px] font-medium text-navy-800 ring-1 ring-ivory-300">{b.fixedOptions.join(' / ')}</span>
        )}
        {b.type === 'TRUE_FALSE' && (
          <label className="inline-flex items-center gap-1.5 text-[13px] text-muted">
            <NumberBox label="Số ý mỗi câu" value={b.statements ?? 4} min={1} max={8} onChange={(statements) => set({ statements })} className="w-14" /> ý/câu
          </label>
        )}

        <Button variant="ghost" size="sm" className="ml-auto px-2 text-critical" aria-label="Bỏ khối câu này" disabled={!canRemove} onClick={onRemove}>
          <Trash2 aria-hidden className="size-4" />
        </Button>
      </div>
      {(b.intro || b.groupIntro || (isChoice(b.type) && b.letters)) && (
        <p className="mt-1.5 line-clamp-2 whitespace-pre-line break-words text-[12px] leading-4 text-subtle">
          {isChoice(b.type) && b.letters && <span className="mr-1 font-medium text-navy-700">[Phương án chỉ ghi chữ cái — nội dung ở băng nghe / tranh]</span>}
          {(b.intro ?? b.groupIntro ?? '').replace(/\{(from|to|sfrom|sto|n)\}/g, '…')}
        </p>
      )}
    </li>
  );
}

function Builder({ t }: { t: ExamTemplate }) {
  const router = useRouter();
  const create = useCreateAssignment();
  const [subject, setSubject] = useState(t.subject);
  // Môn ngoài danh sách gợi ý của mẫu (gõ tự do)
  const [otherSubject, setOtherSubject] = useState(() => !!t.subjects && !t.subjects.includes(t.subject));
  const otherRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(defaultTitle(t, t.subject));
  const [titleTouched, setTitleTouched] = useState(false);
  const [gradeLabel, setGradeLabel] = useState(t.gradeLabel ?? '');
  const [examName, setExamName] = useState(t.examName);
  const [mode, setMode] = useState<AssignmentMode>('PAPER');
  const [kind, setKind] = useState<AssessmentKind>(t.kind);
  const [minutes, setMinutes] = useState(t.minutes);
  const [scale, setScale] = useState(t.totalPoints);
  const [blocks, setBlocks] = useState<EBlock[]>(() => t.blocks.map((b) => ({ ...b, groups: b.groups ? [...b.groups] : undefined, uid: uid() })));
  const [totals, setTotals] = useState<Record<string, number>>(() => ({ ...(t.sectionTotals ?? {}) }));
  const [useSample, setUseSample] = useState(!!t.sample);

  const runs = sectionRuns(blocks);
  const blueprint = useMemo(() => examBlueprint(blocks, totals), [blocks, totals]);
  const count = blocks.reduce((s, b) => s + blockCount(b), 0);
  const raw = Math.round(blueprint.reduce((s, p) => s + p.points, 0) * 100) / 100;
  const hasListening = blocks.some((b) => LISTENING.test(b.section) || LISTENING.test(b.intro ?? ''));
  const tint = TINT[t.tint];

  const update = (uidv: string, next: EBlock) => setBlocks((bs) => bs.map((x) => (x.uid === uidv ? next : x)));
  const renameSection = (from: string, items: EBlock[], to: string) => {
    const ids = new Set(items.map((x) => x.uid));
    setBlocks((bs) => bs.map((x) => (ids.has(x.uid) ? { ...x, section: to } : x)));
    if (totals[from] !== undefined) {
      const { [from]: v, ...rest } = totals;
      setTotals({ ...rest, [to]: v });
    }
  };
  const addBlock = (afterUid: string, section: string) =>
    setBlocks((bs) => {
      const i = bs.findIndex((x) => x.uid === afterUid);
      const nb: EBlock = { uid: uid(), section, type: 'SINGLE_CHOICE', count: 5, points: 1 };
      return [...bs.slice(0, i + 1), nb, ...bs.slice(i + 1)];
    });
  const addSection = () => {
    const name = t.layout?.numberLabel === '' || t.category === 'EN' ? `PART ${runs.length + 1}` : `PHẦN ${ROMAN[runs.length] ?? runs.length + 1}.`;
    setBlocks((bs) => [...bs, { uid: uid(), section: name, type: 'SINGLE_CHOICE', count: 5, points: t.totalPoints === 10 ? 0.25 : 1 }]);
  };

  const submit = async () => {
    if (!title.trim()) return toast.error('Nhập tên đề');
    if (!count) return toast.error('Đề chưa có câu nào');
    if (count > MAX_QUESTIONS) return toast.error(`Đề tối đa ${MAX_QUESTIONS} câu — hiện có ${count} câu`);
    if (!(scale >= 1 && scale <= 1000)) return toast.error('Thang điểm từ 1 đến 1000');
    const restart = !!t.layout?.restartNumbering;
    const start = t.layout?.startNumber ?? 1;
    const activeTotals = Object.fromEntries(Object.entries(totals).filter(([k]) => blocks.some((b) => b.section === k)));
    const skeleton = buildExamQuestions(blocks, { restart, start, sectionTotals: activeTotals });
    // Điền sẵn nội dung mẫu: câu mẫu thay đúng các câu khung theo phần (giữ điểm, lời dẫn)
    let questions = skeleton;
    let filled = 0;
    if (t.sample && useSample) {
      const r = parseAssessmentText(t.sample.text);
      const f = fillDrafts(skeleton, r.questions, { headings: r.headings, answered: r.answered });
      questions = f.questions;
      filled = f.replaced;
    }
    const layout: Partial<PaperLayout> = {
      ...t.layout,
      template: t.layout ? 'custom' : 'standard',
      examTemplate: t.key,
      subject: subject.trim() || t.subject,
      gradeLabel,
      examName,
      duration: `${minutes} phút`,
    };
    try {
      const a = await create.mutateAsync({
        title: title.trim(),
        mode,
        assessmentKind: kind,
        totalPoints: scale,
        ...(mode === 'ONLINE' ? { timeLimitMinutes: Math.min(300, minutes), shuffleOptions: false } : {}),
        questions,
        paperLayout: layout,
      });
      const left = questions.filter((q) => q.draft).length;
      toast.success(filled ? `Đã tạo đề ${questions.length} câu, điền sẵn ${filled} câu mẫu` : `Đã dựng khung đề ${questions.length} câu`, {
        description: left ? 'Câu có dấu ✎ là câu khung — soạn hoặc dán nội dung vào từng phần.' : 'Thầy cô sửa nội dung theo bài của mình, rồi bấm In đề.',
      });
      router.push(`/teacher/assignments/${a.id}?tab=questions`);
    } catch (e) {
      toast.error(errMsg(e, 'Không tạo được đề'));
    }
  };

  return (
    <div>
      <Link href="/teacher/exams" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Tạo đề
      </Link>
      <header className="mt-3 flex min-w-0 items-start gap-3 border-b border-ivory-200 pb-5">
        <span className={cn('grid size-12 shrink-0 place-items-center rounded-xl', tint.soft, tint.text)}>
          <CategoryIcon category={t.category} className="size-6" />
        </span>
        <div className="min-w-0">
          <span className={cn('inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white', tint.solid)}>{t.badge}</span>
          <h1 className="mt-1 break-words font-serif text-[24px] font-semibold leading-8 text-navy-900 sm:text-[26px]">{t.name}</h1>
          <p className="mt-1 max-w-3xl text-[13.5px] text-muted">{t.desc}</p>
          <p className="mt-1 inline-flex items-start gap-1.5 text-[12.5px] text-subtle">
            <BookOpenCheck aria-hidden className="mt-0.5 size-3.5 shrink-0" /> Căn cứ: {t.basis}
          </p>
        </div>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <section className="space-y-4 rounded-sm border border-ivory-300 bg-white p-4 sm:p-5">
            <p className="eyebrow !text-navy-800">1 · Thông tin đề</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Tên đề (để thầy cô tìm lại)" required className="sm:col-span-2">
                {(p) => (
                  <Input
                    {...p}
                    value={title}
                    maxLength={200}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      setTitleTouched(true);
                    }}
                  />
                )}
              </Field>
              <Field label="Môn">
                {(p) =>
                  t.subjects ? (
                    <div className="flex flex-wrap gap-2">
                      <Select
                        {...p}
                        className="min-w-0 flex-1 basis-40"
                        value={otherSubject ? OTHER : subject}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v === OTHER) {
                            // Môn ngoài danh sách: gõ tự do ở ô bên cạnh
                            setOtherSubject(true);
                            requestAnimationFrame(() => otherRef.current?.focus());
                            return;
                          }
                          setOtherSubject(false);
                          setSubject(v);
                          if (!titleTouched) setTitle(defaultTitle(t, v));
                        }}
                      >
                        {t.subjects.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                        <option value={OTHER}>Môn khác (tự nhập)…</option>
                      </Select>
                      {otherSubject && (
                        <Input
                          ref={otherRef}
                          aria-label="Tên môn"
                          className="min-w-0 flex-1 basis-40"
                          value={subject}
                          maxLength={100}
                          placeholder="Vd: Tiếng Trung, Lịch sử – Địa lí…"
                          onChange={(e) => {
                            setSubject(e.target.value);
                            if (!titleTouched) setTitle(defaultTitle(t, e.target.value.trim() || '…'));
                          }}
                        />
                      )}
                    </div>
                  ) : (
                    <Input {...p} value={subject} maxLength={100} onChange={(e) => setSubject(e.target.value)} />
                  )
                }
              </Field>
              <Field label="Lớp / khối / trình độ" hint="Có thể để trống">
                {(p) => <Input {...p} value={gradeLabel} maxLength={60} placeholder="Lớp 9, Khối 12, Lớp B1…" onChange={(e) => setGradeLabel(e.target.value)} />}
              </Field>
              <Field label="Tên đề in trên giấy" className="sm:col-span-2">
                {(p) => <Input {...p} value={examName} maxLength={200} onChange={(e) => setExamName(e.target.value)} />}
              </Field>
              <Field label="Loại đánh giá" hint="Dùng khi tính điểm trung bình trong sổ điểm">
                {(p) => (
                  <Select {...p} value={kind} onChange={(e) => setKind(e.target.value as AssessmentKind)}>
                    {ASSESSMENT_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {ASSESSMENT_KIND_LABELS[k]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Thời gian (phút)">
                  {(p) => <Input {...p} type="number" min={5} max={300} value={minutes} onChange={(e) => setMinutes(Math.max(1, Math.min(300, Number(e.target.value) || 1)))} />}
                </Field>
                <Field label="Thang điểm">{(p) => <Input {...p} type="number" min={1} max={1000} value={scale} onChange={(e) => setScale(Number(e.target.value))} />}</Field>
              </div>
            </div>
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium">Hình thức làm bài</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ['PAPER', ClipboardPen, 'In đề trên giấy', 'In đề, phiếu trả lời, đáp án (tới 4 mã đề); nhập điểm sau khi chấm.'],
                    ['ONLINE', Laptop, 'Làm trực tuyến', 'Học sinh làm trên máy, hẹn giờ, tự chấm phần trắc nghiệm.'],
                  ] as const
                ).map(([m, Icon, name, hint]) => (
                  <label
                    key={m}
                    className={cn(
                      'flex cursor-pointer gap-3 rounded-sm border p-3',
                      mode === m ? 'border-navy-700 bg-navy-100' : 'border-ivory-300 bg-white hover:border-navy-300',
                    )}
                  >
                    <input type="radio" name="mode" className="sr-only" checked={mode === m} onChange={() => setMode(m)} />
                    <Icon aria-hidden className={cn('mt-0.5 size-5 shrink-0', m === 'PAPER' ? 'text-coral-600' : 'text-sky-600')} />
                    <span className="min-w-0">
                      <span className="block text-[14px] font-medium">{name}</span>
                      <span className="block text-[12.5px] leading-5 text-muted">{hint}</span>
                    </span>
                  </label>
                ))}
              </div>
              {mode === 'ONLINE' && hasListening && (
                <p className="mt-2 flex gap-1.5 rounded-xs bg-warning-soft px-3 py-2 text-[12.5px] text-warning">
                  <Headphones aria-hidden className="mt-0.5 size-4 shrink-0" /> Đề có phần nghe: thầy cô phát băng trên lớp (hoặc dán đường link file nghe vào đoạn dẫn của phần).
                </p>
              )}
            </fieldset>
          </section>

          <section className="rounded-sm border border-ivory-300 bg-white p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <p className="eyebrow !text-navy-800">2 · Cấu trúc đề</p>
              <span className="text-[12.5px] text-subtle">Đổi số câu, điểm, thêm bớt phần — tên phần và lời dẫn in đúng như trên đề</span>
            </div>
            <ol className="space-y-4">
              {runs.map((r, ri) => {
                const total = totals[r.section];
                const bp = blueprint[ri];
                return (
                  <li key={r.items[0].uid} className="rounded-sm border border-ivory-300">
                    <div className="flex flex-wrap items-center gap-2 border-b border-ivory-200 bg-ivory-100/70 px-3 py-2">
                      <span className={cn('size-3 shrink-0 rounded-full', SEGMENT[ri % SEGMENT.length])} aria-hidden />
                      <input
                        aria-label={`Tên phần ${ri + 1}`}
                        value={r.section}
                        placeholder="(không có tên phần)"
                        maxLength={300}
                        onChange={(e) => renameSection(r.section, r.items, e.target.value)}
                        className="h-8 min-w-0 flex-1 basis-56 rounded-xs border border-transparent bg-transparent px-1.5 text-[14px] font-semibold text-navy-900 hover:border-ivory-300 focus:border-navy-700 focus:bg-white focus:outline-none"
                      />
                      {total !== undefined && (
                        <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted">
                          Tổng điểm phần{' '}
                          <NumberBox label="Tổng điểm của phần" value={total} min={1} max={1000} onChange={(v) => setTotals({ ...totals, [r.section]: v })} className="w-[72px]" />
                        </span>
                      )}
                      <span className="text-[12.5px] text-muted">
                        <b className="tabular text-ink">{bp?.count ?? 0}</b> câu · <b className="tabular text-ink">{fmtPts(bp?.points ?? 0)}</b> điểm
                      </span>
                    </div>
                    <ul className="space-y-2 p-2.5">
                      {r.items.map((b) => (
                        <BlockRow
                          key={b.uid}
                          b={b}
                          sectionTotal={total}
                          canRemove={blocks.length > 1}
                          onChange={(nb) => update(b.uid, nb)}
                          onRemove={() => setBlocks((bs) => bs.filter((x) => x.uid !== b.uid))}
                        />
                      ))}
                    </ul>
                    <div className="px-2.5 pb-2.5">
                      <Button variant="link" size="sm" onClick={() => addBlock(r.items[r.items.length - 1].uid, r.section)}>
                        <Plus aria-hidden className="size-3.5" /> Thêm dạng câu vào phần này
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ol>
            <Button variant="secondary" size="sm" className="mt-3" onClick={addSection}>
              <Plus aria-hidden className="size-4" /> Thêm phần mới
            </Button>
          </section>
        </div>

        <aside className="min-w-0 lg:sticky lg:top-4 lg:self-start">
          <div className="space-y-4 rounded-sm border border-ivory-300 bg-white p-4">
            <p className="eyebrow !text-navy-800">3 · Tóm tắt đề</p>
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                ['Số câu', String(count)],
                ['Thời gian', `${minutes}′`],
                ['Thang', fmtPts(scale)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xs bg-ivory-100 px-2 py-2">
                  <div className="font-serif text-[20px] font-bold leading-6 text-navy-900 tabular">{v}</div>
                  <div className="text-[11.5px] text-muted">{k}</div>
                </div>
              ))}
            </div>
            <StructureBar parts={blueprint} />
            <ul className="space-y-1.5 text-[13px]">
              {blueprint.map((p, i) => (
                <li key={i} className="flex min-w-0 items-start gap-2">
                  <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', SEGMENT[i % SEGMENT.length])} aria-hidden />
                  <span className="min-w-0 flex-1 break-words">{p.section || <i className="text-subtle">(không có tên phần)</i>}</span>
                  <span className="shrink-0 tabular text-muted">
                    {p.count} câu · {fmtPts(p.points)}đ
                  </span>
                </li>
              ))}
            </ul>
            <p className="border-t border-ivory-200 pt-3 text-[12.5px] text-muted">
              Tổng điểm câu: <b className="tabular text-ink">{fmtPts(raw)}</b>
              {Math.abs(raw - scale) > 0.001 && <> → quy đổi tỉ lệ về thang {fmtPts(scale)}</>}
              {count > MAX_QUESTIONS && <span className="block font-medium text-critical">Tối đa {MAX_QUESTIONS} câu một đề — hãy bớt câu.</span>}
            </p>
            {t.scoreNote && (
              <p className="flex gap-1.5 rounded-xs bg-sun-100 px-3 py-2 text-[12.5px] leading-5 text-navy-800">
                <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-600" /> {t.scoreNote}
              </p>
            )}
            {t.sample && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xs border border-rose-600/25 bg-rose-100/60 px-3 py-2.5 text-[13px] leading-5 text-navy-900">
                <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-rose-600" checked={useSample} onChange={(e) => setUseSample(e.target.checked)} />
                <span className="min-w-0">
                  <b>Điền sẵn nội dung mẫu</b>
                  <span className="block text-[12.5px] text-muted">{t.sample.name}. Bỏ chọn để nhận khung trống.</span>
                </span>
              </label>
            )}
            <Button className="w-full" loading={create.isPending} onClick={submit} disabled={!count || count > MAX_QUESTIONS}>
              <Wand2 aria-hidden className="size-4" /> {t.sample && useSample ? 'Tạo đề có nội dung mẫu' : 'Tạo khung đề'}
            </Button>
            <p className="text-[12px] leading-5 text-subtle">
              <Sparkles aria-hidden className="mr-1 inline size-3.5 text-amber-600" />
              Sau khi tạo: mỗi phần có nút <b>Dán câu hỏi vào phần này</b> — dán đề từ Word, hệ thống thay đúng các câu khung và giữ điểm, lời dẫn.
            </p>
          </div>
          {count > 0 && count <= MAX_QUESTIONS && (
            <AiPromptPanel
              className="mt-4"
              note="Prompt theo đúng cấu trúc đang chỉnh ở bên (số câu, điểm, tên phần). Có thể chép ngay bây giờ, bấm Tạo khung đề, rồi dán kết quả AI vào."
              build={(topic, notes) =>
                examAiPrompt(
                  buildExamQuestions(blocks, {
                    restart: !!t.layout?.restartNumbering,
                    start: t.layout?.startNumber ?? 1,
                    sectionTotals: Object.fromEntries(Object.entries(totals).filter(([k]) => blocks.some((b) => b.section === k))),
                  }),
                  {
                  templateName: t.name,
                  basis: t.basis,
                  examName,
                  subject,
                  gradeLabel,
                  minutes,
                  totalPoints: scale,
                  topic,
                  notes,
                  restart: !!t.layout?.restartNumbering,
                  start: t.layout?.startNumber ?? 1,
                  },
                )
              }
            />
          )}
        </aside>
      </div>
    </div>
  );
}

export function ExamBuilderPage({ templateKey }: { templateKey: string | null }) {
  const t = findExamTemplate(templateKey);
  if (!t)
    return (
      <EmptyState
        title="Không tìm thấy mẫu đề"
        description="Mẫu đề này không còn trong danh sách."
        action={
          <Link href="/teacher/exams" className="text-[14px] font-medium text-navy-700 hover:underline">
            ← Về danh sách mẫu đề
          </Link>
        }
      />
    );
  return <Builder key={t.key} t={t} />;
}

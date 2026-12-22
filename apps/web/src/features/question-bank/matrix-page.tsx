'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ArrowLeft, Copy, Dices, FilePlus2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  ASSESSMENT_KIND_LABELS,
  ASSESSMENT_KINDS,
  BANK_LEVEL_INFO,
  BANK_LEVELS,
  BANK_NO_TOPIC,
  MATRIX_PRESETS,
  matrixSummary,
  QUESTION_TYPE_INFO,
  QUESTION_TYPES,
  validateMatrix,
  type AssessmentKind,
  type AssessmentQuestionType,
  type AssignmentMode,
  type BankLevel,
  type MatrixCell,
} from '@teacheros/shared';
import { Button, buttonClass } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader, SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { errMsg, fmtScore } from '@/features/assignments/shared-ui';
import { cn } from '@/lib/cn';
import { useBankFacets, useCreateFromMatrix, useMatrixPreview, type BankFacetCell, type MatrixPreview } from './api';
import { BankItemMeta, LEVEL_STYLE, QuestionWithKey } from './bank-parts';

interface Row extends MatrixCell {
  key: number;
}
let seq = 0;
const rowsOf = (cells: MatrixCell[]): Row[] => cells.map((c) => ({ ...c, key: ++seq }));
const cellsOf = (rows: Row[]): MatrixCell[] => rows.map(({ topic, type, level, count, points }) => ({ topic, type, level, count, points }));

const available = (cells: BankFacetCell[], r: MatrixCell) =>
  cells.filter((c) => c.type === r.type && (r.level === null || c.level === r.level) && (r.topic === null || (c.topic ?? BANK_NO_TOPIC) === r.topic)).reduce((t, c) => t + c.count, 0);

export function MatrixPage() {
  const router = useRouter();
  const facets = useBankFacets();
  const preview = useMatrixPreview();
  const create = useCreateFromMatrix();
  const [grade, setGrade] = useState('');
  const [subject, setSubject] = useState('');
  const [rows, setRows] = useState<Row[]>(() => rowsOf(MATRIX_PRESETS[0].cells));
  const [result, setResult] = useState<{ of: string; data: MatrixPreview } | null>(null);
  const [exam, setExam] = useState({ title: '', mode: 'ONLINE' as AssignmentMode, kind: 'TX' as AssessmentKind, minutes: '15' });

  const all = useMemo(() => facets.data?.cells ?? [], [facets.data]);
  const grades = [...new Set(all.map((c) => c.gradeLevel).filter((g): g is number => g !== null))].sort((a, b) => a - b);
  const subjects = [...new Set(all.map((c) => c.subject))];
  const scope = all.filter((c) => (!grade || c.gradeLevel === Number(grade)) && (!subject || c.subject === subject));
  const topics = [...new Set(scope.map((c) => c.topic ?? BANK_NO_TOPIC))].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  const cells = cellsOf(rows);
  const sum = matrixSummary(cells);
  const errors = validateMatrix(cells);
  const body = { cells, gradeLevel: Number(grade) || undefined, subject: subject || undefined };
  const signature = JSON.stringify(body);
  // Đổi ma trận sau khi rút thử → bộ câu cũ không còn đúng
  const shown = result?.of === signature ? result.data : null;

  const patch = (key: number, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const draw = async () => {
    try {
      setResult({ of: signature, data: await preview.mutateAsync(body) });
    } catch (e) {
      toast.error(errMsg(e, 'Không rút được câu'));
    }
  };
  const submit = async () => {
    if (!exam.title.trim()) return toast.error('Nhập tên đề');
    try {
      const a = await create.mutateAsync({
        ...body,
        seed: shown!.seed,
        title: exam.title.trim(),
        mode: exam.mode,
        assessmentKind: exam.kind,
        timeLimitMinutes: exam.mode === 'ONLINE' && Number(exam.minutes) > 0 ? Number(exam.minutes) : undefined,
      });
      toast.success(`Đã tạo đề ${sum.count} câu`);
      router.push(`/teacher/assignments/${a.id}?tab=questions`);
    } catch (e) {
      toast.error(errMsg(e, 'Không tạo được đề'));
    }
  };

  if (facets.isError) return <ErrorState error={facets.error} onRetry={() => facets.refetch()} />;

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link href="/teacher/question-bank" className="inline-flex items-center gap-1 hover:underline">
            <ArrowLeft aria-hidden className="size-3.5" /> Ngân hàng câu hỏi
          </Link>
        }
        title="Tạo đề từ ma trận"
        description="Mỗi dòng là một yêu cầu: lấy bao nhiêu câu, dạng nào, mức độ nào, thuộc bài nào. Hệ thống ưu tiên câu ít dùng và không lặp câu trong đề."
      />
      {facets.isPending ? (
        <ListSkeleton rows={6} />
      ) : !all.length ? (
        <EmptyState
          className="mt-6"
          title="Ngân hàng chưa có câu nào"
          description="Cần có câu hỏi trước khi rút đề."
          action={
            <Link href="/teacher/question-bank" className={buttonClass('primary', 'sm')}>
              Thêm câu hỏi
            </Link>
          }
        />
      ) : (
        <div className="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-8">
            <section>
              <SectionRule title="Bắt đầu từ mẫu" />
              <div className="grid gap-3 sm:grid-cols-3">
                {MATRIX_PRESETS.map((p) => (
                  <button key={p.key} type="button" onClick={() => setRows(rowsOf(p.cells))} className="rounded-sm border border-ivory-300 bg-white p-3 text-left hover:border-navy-300">
                    <b className="font-serif text-[16px] text-navy-900">{p.name}</b>
                    <span className="mt-1 block text-[12.5px] text-muted">{p.desc}</span>
                  </button>
                ))}
              </div>
            </section>

            <section>
              <SectionRule title="Ma trận đề" aside={`${sum.count} câu, ${fmtScore(sum.points)} điểm`} />
              <div className="mb-3 grid gap-3 sm:grid-cols-2">
                <Field label="Lấy câu của khối">
                  {(p) => (
                    <Select {...p} value={grade} onChange={(e) => setGrade(e.target.value)}>
                      <option value="">Mọi khối</option>
                      {grades.map((g) => (
                        <option key={g} value={g}>
                          Khối {g}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                {subjects.length > 1 && (
                  <Field label="Môn">
                    {(p) => (
                      <Select {...p} value={subject} onChange={(e) => setSubject(e.target.value)}>
                        <option value="">Mọi môn</option>
                        {subjects.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </Select>
                    )}
                  </Field>
                )}
              </div>
              <ol className="space-y-2">
                {rows.map((r, i) => {
                  const have = available(scope, r);
                  const short = have < r.count || shown?.shortages.some((s) => s.cell === i);
                  const gone = r.topic !== null && !topics.includes(r.topic);
                  return (
                    <li key={r.key} className={cn('grid grid-cols-2 items-end gap-2 rounded-sm border bg-white p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_80px_80px_auto]', short ? 'border-critical/50' : 'border-ivory-300')}>
                      <label className="col-span-full min-w-0 text-[12px] text-muted">
                        Chủ đề
                        <Select value={r.topic ?? ''} onChange={(e) => patch(r.key, { topic: e.target.value || null })}>
                          <option value="">Mọi chủ đề</option>
                          {gone && <option value={r.topic!}>{r.topic} (không có câu)</option>}
                          {topics.map((t) => (
                            <option key={t}>{t}</option>
                          ))}
                        </Select>
                      </label>
                      <label className="min-w-0 text-[12px] text-muted">
                        Dạng câu
                        <Select value={r.type} onChange={(e) => patch(r.key, { type: e.target.value as AssessmentQuestionType })}>
                          {QUESTION_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {QUESTION_TYPE_INFO[t].short}
                            </option>
                          ))}
                        </Select>
                      </label>
                      <label className="min-w-0 text-[12px] text-muted">
                        Mức độ
                        <Select value={r.level ?? ''} onChange={(e) => patch(r.key, { level: (e.target.value as BankLevel) || null })}>
                          <option value="">Mọi mức độ</option>
                          {BANK_LEVELS.map((l) => (
                            <option key={l} value={l}>
                              {BANK_LEVEL_INFO[l].name}
                            </option>
                          ))}
                        </Select>
                      </label>
                      <label className="text-[12px] text-muted">
                        Số câu
                        <Input type="number" min={1} max={200} value={r.count || ''} onChange={(e) => patch(r.key, { count: Math.floor(Number(e.target.value)) || 0 })} />
                      </label>
                      <label className="text-[12px] text-muted">
                        Điểm/câu
                        <Input type="number" min={0.05} step={0.05} value={r.points || ''} onChange={(e) => patch(r.key, { points: Number(e.target.value) || 0 })} />
                      </label>
                      <div className="col-span-2 flex justify-end gap-1 md:col-span-1">
                        <Button size="sm" variant="ghost" className="h-10 px-2" aria-label={`Nhân đôi dòng ${i + 1}`} onClick={() => setRows((rs) => rs.flatMap((x) => (x.key === r.key ? [x, { ...x, key: ++seq }] : [x])))}>
                          <Copy aria-hidden className="size-4" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-10 px-2 text-critical" aria-label={`Xóa dòng ${i + 1}`} disabled={rows.length < 2} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                          <Trash2 aria-hidden className="size-4" />
                        </Button>
                      </div>
                      <p className={cn('col-span-full text-[12.5px]', short ? 'text-critical' : 'text-subtle')}>
                        Ngân hàng có {have} câu phù hợp{have < r.count ? `, còn thiếu ${r.count - have} câu` : short ? ', nhưng không đủ sau khi chia cho các dòng khác' : ''}
                      </p>
                    </li>
                  );
                })}
              </ol>
              <Button variant="secondary" size="sm" className="mt-3" onClick={() => setRows((rs) => [...rs, { ...(rs[rs.length - 1] ?? { topic: null, type: 'SINGLE_CHOICE', level: 'NB', count: 4, points: 0.25 }), key: ++seq }])}>
                <Plus aria-hidden className="size-4" /> Thêm dòng
              </Button>
            </section>

            {shown && (
              <section aria-live="polite">
                <SectionRule
                  title="Câu được rút"
                  aside={
                    <Button size="sm" variant="secondary" loading={preview.isPending} onClick={draw}>
                      <Dices aria-hidden className="size-4" /> Rút bộ khác
                    </Button>
                  }
                />
                {shown.shortages.length > 0 && <p className="mb-3 rounded-xs bg-critical-soft px-3 py-2 text-[13.5px] text-critical">Còn thiếu câu ở {shown.shortages.length} dòng (viền đỏ phía trên). Giảm số câu hoặc bổ sung câu vào ngân hàng.</p>}
                <ol className="space-y-3">
                  {shown.picked.flat().map((it, i) => (
                    <li key={it.id} className="rounded-sm border border-ivory-300 bg-white p-3">
                      <p className="mb-1 text-[12.5px] font-semibold text-muted">{i + 1}</p>
                      <QuestionWithKey q={it.question} />
                      <div className="mt-2">
                        <BankItemMeta it={it} />
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>

          <aside>
            <div className="space-y-4 rounded-sm border border-ivory-300 bg-white p-4 xl:sticky xl:top-4">
              <h2 className="font-serif text-[18px] font-semibold text-navy-900">Đề sẽ tạo</h2>
              <div>
                <p className="text-[13.5px]">
                  <b className="tabular">{sum.count}</b> câu, tổng <b className="tabular">{fmtScore(sum.points)}</b> điểm
                </p>
                <div aria-hidden className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-ivory-200">
                  {BANK_LEVELS.map((l) => sum.byLevel[l] > 0 && <span key={l} className={LEVEL_STYLE[l].bar} style={{ flexGrow: sum.byLevel[l] }} />)}
                  {sum.byLevel.ANY > 0 && <span className="bg-navy-300" style={{ flexGrow: sum.byLevel.ANY }} />}
                </div>
                <ul className="mt-2 space-y-0.5 text-[12.5px] text-muted">
                  {BANK_LEVELS.filter((l) => sum.byLevel[l] > 0).map((l) => (
                    <li key={l} className="flex justify-between">
                      <span>{BANK_LEVEL_INFO[l].name}</span>
                      <span className="tabular">
                        {fmtScore(sum.byLevel[l])} điểm ({Math.round((sum.byLevel[l] / (sum.points || 1)) * 100)}%)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              {errors.length > 0 && <p className="text-[12.5px] text-critical">{errors[0]}</p>}
              {!shown ? (
                <Button className="w-full" disabled={errors.length > 0} loading={preview.isPending} onClick={draw}>
                  <Dices aria-hidden className="size-4" /> Rút thử câu
                </Button>
              ) : (
                <form
                  className="space-y-3 border-t border-ivory-200 pt-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submit();
                  }}
                >
                  <Field label="Tên đề" required>
                    {(p) => <Input {...p} value={exam.title} maxLength={200} placeholder="Kiểm tra 15 phút, bài 3" onChange={(e) => setExam({ ...exam, title: e.target.value })} />}
                  </Field>
                  <Field label="Hình thức">
                    {(p) => (
                      <Select {...p} value={exam.mode} onChange={(e) => setExam({ ...exam, mode: e.target.value as AssignmentMode })}>
                        <option value="ONLINE">Làm trên máy</option>
                        <option value="PAPER">In ra giấy</option>
                      </Select>
                    )}
                  </Field>
                  <Field label="Loại đánh giá">
                    {(p) => (
                      <Select {...p} value={exam.kind} onChange={(e) => setExam({ ...exam, kind: e.target.value as AssessmentKind })}>
                        {ASSESSMENT_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {ASSESSMENT_KIND_LABELS[k]}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  {exam.mode === 'ONLINE' && (
                    <Field label="Thời gian (phút)" hint="Trống = không giới hạn.">
                      {(p) => <Input {...p} type="number" min={1} max={300} value={exam.minutes} onChange={(e) => setExam({ ...exam, minutes: e.target.value })} />}
                    </Field>
                  )}
                  <Button type="submit" className="w-full" disabled={shown.shortages.length > 0} loading={create.isPending}>
                    <FilePlus2 aria-hidden className="size-4" /> Tạo đề với các câu này
                  </Button>
                </form>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

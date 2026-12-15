'use client';

import Link from 'next/link';
import { Fragment, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Layers, PencilLine, Plus, Printer, RotateCcw, Save, Shuffle, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  applyCode,
  examGroups,
  canShuffleQuestions,
  legacyCodes,
  makeCode,
  makeCodes,
  materializeCode,
  MAX_CODES,
  nextCodeNumber,
  optionOrder,
  questionNumbers,
  type AssessmentQuestion,
  type ExamCode,
} from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { EmptyState } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import type { AssignmentDetail } from '@/types/assessment';
import { useUpdateAssignment } from './api';
import { QuestionCard } from './question-editor';
import { errMsg, fmtScore } from './shared-ui';

const L = (i: number) => String.fromCharCode(65 + i);
const rnd = () => Math.random().toString(36).slice(2, 10);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Đáp án ngắn gọn của một câu (để soát nhanh từng mã đề). */
function keyOf(q: AssessmentQuestion): string {
  switch (q.type) {
    case 'SINGLE_CHOICE':
      return L(q.answer);
    case 'MULTIPLE_CHOICE':
      return q.answers.map(L).join('');
    case 'TRUE_FALSE':
      return q.statements.map((s) => (s.answer ? 'Đ' : 'S')).join('');
    case 'SHORT_ANSWER':
      return q.accepted[0] ?? '';
    case 'FILL_BLANK':
      return '…';
    case 'ESSAY':
      return 'TL';
  }
}

/** Nội dung câu thu gọn: lời câu hỏi + phương án (tô xanh đáp án đúng). */
function QuestionPreview({ q }: { q: AssessmentQuestion }) {
  return (
    <div className="min-w-0">
      <p className="line-clamp-2 whitespace-pre-line break-words text-[14px] text-ink">{q.prompt || <span className="text-subtle">(không có lời câu hỏi)</span>}</p>
      {(q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') && (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {q.options.map((o, i) => {
            const ok = q.type === 'SINGLE_CHOICE' ? q.answer === i : q.answers.includes(i);
            return (
              <li key={i} className={cn('max-w-full truncate rounded-xs border px-2 py-0.5 text-[12.5px]', ok ? 'border-leaf-600/40 bg-leaf-100 font-medium text-leaf-600' : 'border-ivory-300 bg-white text-muted')}>
                <b>{L(i)}.</b> {o || '…'}
              </li>
            );
          })}
        </ul>
      )}
      {q.type === 'TRUE_FALSE' && (
        <p className="mt-1 text-[12.5px] text-muted">
          {q.statements.map((s, i) => (
            <span key={i} className="mr-2">
              {String.fromCharCode(97 + i)}) <b className={s.answer ? 'text-leaf-600' : 'text-critical'}>{s.answer ? 'Đ' : 'S'}</b>
            </span>
          ))}
        </p>
      )}
      {q.type === 'SHORT_ANSWER' && <p className="mt-1 text-[12.5px] text-muted">Đáp án: {q.accepted.filter(Boolean).join(' | ') || '—'}</p>}
    </div>
  );
}

/** Thẻ "Mã đề": tạo nhiều mã đề, xem từng mã, đổi vị trí câu / trộn lại phương án / sửa riêng câu cho từng mã. */
export function ExamCodesPanel({ a }: { a: AssignmentDetail }) {
  const update = useUpdateAssignment(a.id);
  const layout = a.paperLayout;
  const saved = layout.codes;
  const [codes, setCodes] = useState<ExamCode[]>(saved);
  const [sel, setSel] = useState<number | null>(saved[0]?.code ?? null);
  const [gen, setGen] = useState(saved.length === 0);
  const [count, setCount] = useState(Math.max(2, layout.versions));
  const [first, setFirst] = useState(layout.firstCode || 101);
  const [keepFirst, setKeepFirst] = useState(true);
  const [shufQ, setShufQ] = useState(true);
  const [shufO, setShufO] = useState(true);
  const [editing, setEditing] = useState<AssessmentQuestion | null>(null);
  const dirty = !same(codes, saved);
  const qs = a.questions;
  const sectioned = !canShuffleQuestions(qs);

  const cur = codes.find((c) => c.code === sel) ?? codes[0] ?? null;
  const mat = useMemo(() => (cur ? materializeCode(qs, cur) : []), [qs, cur]);
  const nums = useMemo(() => questionNumbers(mat, layout.restartNumbering, layout.startNumber), [mat, layout.restartNumbering, layout.startNumber]);
  const origNums = useMemo(() => questionNumbers(qs, layout.restartNumbering, layout.startNumber), [qs, layout.restartNumbering, layout.startNumber]);
  const groups = useMemo(() => examGroups(mat), [mat]);
  const byId = useMemo(() => new Map(qs.map((q) => [q.id, q])), [qs]);

  if (!qs.length) return <EmptyState title="Chưa có câu hỏi" description="Soạn câu hỏi ở thẻ “Đề kiểm tra” trước, rồi quay lại đây để tạo các mã đề." />;

  const patch = (fn: (c: ExamCode) => ExamCode) => cur && setCodes((cs) => cs.map((c) => (c.code === cur.code ? fn(c) : c)));
  const save = async () => {
    try {
      await update.mutateAsync({ paperLayout: { ...layout, codes, printCodes: layout.printCodes.filter((n) => codes.some((c) => c.code === n)) } });
      toast.success(codes.length ? `Đã lưu ${codes.length} mã đề` : 'Đã xoá các mã đề — khi in sẽ trộn tự động như trước');
    } catch (e) {
      toast.error(errMsg(e, 'Không lưu được mã đề'));
    }
  };
  const generate = () => {
    const made = makeCodes(qs, count, first, { seed: rnd(), keepFirst, shuffleQuestions: shufQ, shuffleOptions: shufO });
    setCodes(made);
    setSel(made[0].code);
    setGen(false);
    toast.success(`Đã tạo ${made.length} mã đề: ${made.map((c) => c.code).join(', ')}`, { description: 'Xem lại từng mã rồi bấm “Lưu mã đề”.' });
  };
  const addOne = () => {
    const n = nextCodeNumber(codes, first);
    const c = makeCode(qs, n, { seed: rnd(), shuffleQuestions: shufQ, shuffleOptions: shufO });
    setCodes([...codes, c]);
    setSel(n);
  };
  const copyCode = () => {
    if (!cur) return;
    const n = nextCodeNumber(codes, first);
    setCodes([...codes, { ...structuredClone(cur), code: n }]);
    setSel(n);
  };
  const removeCode = () => {
    if (!cur) return;
    const rest = codes.filter((c) => c.code !== cur.code);
    setCodes(rest);
    setSel(rest[0]?.code ?? null);
    if (!rest.length) setGen(true);
  };
  const renumber = (n: number) => {
    if (!cur || !Number.isInteger(n) || n < 1 || n > 9999) return;
    if (codes.some((c) => c.code === n && c !== cur)) return toast.error(`Mã ${n} đã có`);
    patch((c) => ({ ...c, code: n }));
    setSel(n);
  };
  /** Đổi chỗ câu với câu bên cạnh (chỉ trong cùng phần) */
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    const g = (k: number) => groups.findIndex((x) => x.questions.some((q) => q.id === mat[k]?.id));
    if (j < 0 || j >= mat.length || g(i) !== g(j)) return;
    const order = mat.map((q) => q.id);
    [order[i], order[j]] = [order[j], order[i]];
    patch((c) => ({ ...c, order }));
  };
  const reshuffleOptions = (id: string) => {
    const q = byId.get(id);
    if (!q) return;
    const p = optionOrder(q, rnd());
    if (!p) return;
    patch((c) => ({ ...c, options: { ...c.options, [id]: p } }));
  };
  const saveReplace = (nq: AssessmentQuestion) => {
    const orig = byId.get(nq.id);
    patch((c) => {
      const replace = { ...c.replace };
      const plain = orig ? applyCode(orig, { ...c, replace: {} }) : null;
      if (plain && same({ ...plain }, { ...nq })) delete replace[nq.id];
      else replace[nq.id] = nq;
      return { ...c, replace: Object.keys(replace).length ? replace : undefined };
    });
    setEditing(null);
  };
  const dropReplace = (id: string) =>
    patch((c) => {
      const replace = { ...c.replace };
      delete replace[id];
      return { ...c, replace: Object.keys(replace).length ? replace : undefined };
    });

  const replacedCount = cur ? Object.keys(cur.replace ?? {}).filter((id) => byId.has(id)).length : 0;
  const choiceKeys = mat.filter((q) => q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE' || q.type === 'TRUE_FALSE');

  return (
    <div className="space-y-5">
      {/* Danh sách mã đề */}
      <section className="rounded-sm border border-ivory-300 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Layers aria-hidden className="size-5 text-grape-600" />
          <h2 className="font-serif text-[17px] font-semibold text-navy-900">Mã đề {codes.length > 0 && <span className="text-muted">({codes.length})</span>}</h2>
          <span className="ml-auto flex flex-wrap gap-2">
            {codes.length > 0 && codes.length < MAX_CODES && (
              <Button size="sm" variant="secondary" onClick={addOne}>
                <Plus aria-hidden className="size-4" /> Thêm 1 mã
              </Button>
            )}
            {codes.length > 0 && (
              <Button size="sm" variant={gen ? 'primary' : 'secondary'} onClick={() => setGen(!gen)}>
                <Shuffle aria-hidden className="size-4" /> Tạo lại bộ mã đề
              </Button>
            )}
            <Link
              href={`/teacher/assignments/${a.id}/print`}
              aria-disabled={dirty}
              onClick={(e) => dirty && (e.preventDefault(), toast.message('Bấm “Lưu mã đề” trước khi in'))}
              className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-sun-500 px-3 text-[13px] font-semibold text-navy-950 hover:bg-sun-100"
            >
              <Printer aria-hidden className="size-4" /> In đề
            </Link>
          </span>
        </div>
        {codes.length > 0 && (
          <div role="tablist" aria-label="Chọn mã đề" className="mt-3 flex flex-wrap gap-1.5">
            {codes.map((c) => {
              const edits = Object.keys(c.replace ?? {}).length;
              return (
                <button
                  key={c.code}
                  type="button"
                  role="tab"
                  aria-selected={cur?.code === c.code}
                  onClick={() => setSel(c.code)}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[14px] font-semibold tabular transition-colors',
                    cur?.code === c.code ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 bg-white text-navy-800 hover:border-navy-300 hover:bg-ivory-100',
                  )}
                >
                  {c.code}
                  {edits > 0 && <span className={cn('rounded-full px-1.5 text-[11px]', cur?.code === c.code ? 'bg-sun-500 text-navy-950' : 'bg-sun-100 text-amber-600')}>✎{edits}</span>}
                </button>
              );
            })}
          </div>
        )}
        {gen && (
          <div className="mt-4 rounded-sm border border-grape-600/25 bg-grape-100/40 p-4">
            <p className="mb-3 text-[13.5px] text-ink">
              {codes.length ? <b className="text-warning">Tạo lại sẽ thay toàn bộ {codes.length} mã đề hiện có (cả các câu đã sửa riêng). </b> : null}
              Mỗi mã đề trộn thứ tự câu <b>trong từng phần</b> (không đổi thứ tự các phần) và trộn phương án trắc nghiệm; đáp án được đổi theo.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-[13px] text-muted">
                Số mã đề
                <Input type="number" min={1} max={MAX_CODES} value={count} onChange={(e) => setCount(Math.max(1, Math.min(MAX_CODES, Math.round(Number(e.target.value)) || 1)))} className="mt-1 h-9 w-24" />
              </label>
              <label className="text-[13px] text-muted">
                Mã bắt đầu từ
                <Input type="number" min={1} max={9990} value={first} onChange={(e) => setFirst(Math.max(1, Math.min(9990, Math.round(Number(e.target.value)) || 101)))} className="mt-1 h-9 w-28" />
              </label>
              <p className="pb-2 text-[13px] text-subtle">
                → {Array.from({ length: Math.min(count, 6) }, (_, i) => first + i).join(', ')}
                {count > 6 ? ` … ${first + count - 1}` : ''}
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[13.5px]">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={keepFirst} onChange={(e) => setKeepFirst(e.target.checked)} className="size-4 accent-navy-700" /> Mã đầu giữ nguyên như đề gốc
              </label>
              <label className={cn('flex items-center gap-2', sectioned && 'text-subtle')} title={sectioned ? 'Đề chia phần theo mẫu / có bài đọc dùng chung: giữ thứ tự câu để câu không tách khỏi bài đọc' : undefined}>
                <input type="checkbox" checked={shufQ && !sectioned} disabled={sectioned} onChange={(e) => setShufQ(e.target.checked)} className="size-4 accent-navy-700" /> Trộn thứ tự câu
                {sectioned && <span className="text-[12px]">(đề có bài đọc — giữ thứ tự)</span>}
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={shufO} onChange={(e) => setShufO(e.target.checked)} className="size-4 accent-navy-700" /> Trộn phương án A B C D
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" onClick={generate}>
                <Shuffle aria-hidden className="size-4" /> Tạo {count} mã đề
              </Button>
              {!codes.length && layout.versions > 1 && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const made = legacyCodes(qs, layout, a.id);
                    setCodes(made);
                    setSel(made[0].code);
                    setGen(false);
                  }}
                  title="Lưu lại đúng các mã đề đang in tự động — đề đã phát cho học sinh không bị đổi"
                >
                  Giữ đúng {layout.versions} mã đang in ({layout.firstCode}–{layout.firstCode + layout.versions - 1})
                </Button>
              )}
              {codes.length > 0 && (
                <Button size="sm" variant="ghost" onClick={() => setGen(false)}>
                  Thôi
                </Button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Một mã đề */}
      {cur && (
        <section className="rounded-sm border border-ivory-300 bg-white">
          <div className="flex flex-wrap items-center gap-2 border-b border-ivory-200 px-4 py-3">
            <label className="flex items-center gap-2 whitespace-nowrap font-serif text-[16px] font-semibold text-navy-900">
              Mã đề
              <Input
                aria-label="Số mã đề"
                type="number"
                min={1}
                max={9999}
                key={cur.code}
                defaultValue={cur.code}
                onBlur={(e) => Number(e.target.value) !== cur.code && renumber(Math.round(Number(e.target.value)))}
                className="h-9 w-24 text-[15px] font-semibold tabular"
              />
            </label>
            <span className="text-[13px] text-muted">
              {mat.length} câu{replacedCount > 0 && <span className="text-amber-600"> · {replacedCount} câu sửa riêng</span>}
            </span>
            <span className="ml-auto flex flex-wrap gap-1">
              <Button size="sm" variant="ghost" disabled={sectioned} title={sectioned ? 'Đề có bài đọc dùng chung: giữ thứ tự câu' : 'Trộn lại thứ tự câu trong từng phần'} onClick={() => patch((c) => ({ ...c, order: makeCode(qs, c.code, { seed: rnd(), shuffleOptions: false }).order }))}>
                <Shuffle aria-hidden className="size-4" /> Trộn lại câu
              </Button>
              <Button size="sm" variant="ghost" onClick={() => patch((c) => ({ ...c, options: makeCode(qs, c.code, { seed: rnd(), shuffleQuestions: false }).options }))}>
                <Shuffle aria-hidden className="size-4" /> Trộn lại phương án
              </Button>
              <Button size="sm" variant="ghost" title="Thứ tự câu và phương án như đề gốc (giữ các câu sửa riêng)" onClick={() => patch((c) => ({ ...c, order: qs.map((q) => q.id), options: undefined }))}>
                <RotateCcw aria-hidden className="size-4" /> Như đề gốc
              </Button>
              {codes.length < MAX_CODES && (
                <Button size="sm" variant="ghost" title="Nhân bản mã này thành mã mới" onClick={copyCode}>
                  <Copy aria-hidden className="size-4" /> Nhân bản
                </Button>
              )}
              <Link
                href={`/teacher/assignments/${a.id}/print?code=${cur.code}`}
                onClick={(e) => dirty && (e.preventDefault(), toast.message('Bấm “Lưu mã đề” trước khi in'))}
                className="inline-flex h-8 items-center gap-1.5 rounded-sm px-2.5 text-[13px] font-medium text-navy-800 hover:bg-ivory-100"
              >
                <Printer aria-hidden className="size-4" /> In mã này
              </Link>
              <Button size="sm" variant="ghost" className="text-critical" onClick={removeCode}>
                <Trash2 aria-hidden className="size-4" /> Xoá mã
              </Button>
            </span>
          </div>

          {choiceKeys.length > 0 && (
            <div className="border-b border-ivory-200 bg-ivory-50 px-4 py-2.5">
              <p className="mb-1 text-[12px] font-medium uppercase tracking-wide text-subtle">Đáp án nhanh mã {cur.code}</p>
              <p className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[13px] text-ink">
                {choiceKeys.map((q) => (
                  <span key={q.id}>
                    {nums.get(q.id)}.<b className="text-leaf-600">{keyOf(q)}</b>
                  </span>
                ))}
              </p>
            </div>
          )}

          <ol className="divide-y divide-ivory-200">
            {groups.map((g) => (
              <Fragment key={g.id}>
                {(groups.length > 1 || g.title) && (
                  <li className="bg-navy-100/50 px-4 py-2 text-[13px] font-semibold text-navy-800">
                    {g.roman}. {g.title || 'Phần chung'} <span className="font-normal text-muted">· {g.questions.length} câu · {fmtScore(g.points)}đ</span>
                  </li>
                )}
                {g.questions.map((q) => {
                  const i = mat.findIndex((x) => x.id === q.id);
                  const orig = byId.get(q.id)!;
                  const rep = !!cur.replace?.[q.id];
                  const canShuffle = !rep && !!optionOrder(orig, 'x');
                  const gi = (k: number) => groups.findIndex((x) => x.questions.some((y) => y.id === mat[k]?.id));
                  return (
                    <li key={q.id} className={cn('flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start', rep && 'bg-sun-100/40')}>
                      <div className="flex shrink-0 items-center gap-2 sm:w-36 sm:flex-col sm:items-start sm:gap-1">
                        <span className="rounded-xs bg-navy-900 px-2 py-0.5 font-serif text-[13.5px] font-semibold text-ivory-50">Câu {nums.get(q.id)}</span>
                        <span className="text-[12px] text-subtle">gốc: câu {origNums.get(q.id)}</span>
                        {rep && <span className="rounded-full bg-sun-500 px-2 py-0.5 text-[11.5px] font-semibold text-navy-950">Sửa riêng</span>}
                      </div>
                      <div className="min-w-0 flex-1">
                        <QuestionPreview q={q} />
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-0.5 sm:justify-end">
                        <Button variant="ghost" size="sm" className="px-2" aria-label="Lên" title="Đổi chỗ với câu trên (trong cùng phần)" disabled={i === 0 || gi(i - 1) !== gi(i)} onClick={() => move(i, -1)}>
                          <ArrowUp aria-hidden className="size-4" />
                        </Button>
                        <Button variant="ghost" size="sm" className="px-2" aria-label="Xuống" title="Đổi chỗ với câu dưới (trong cùng phần)" disabled={i === mat.length - 1 || gi(i + 1) !== gi(i)} onClick={() => move(i, 1)}>
                          <ArrowDown aria-hidden className="size-4" />
                        </Button>
                        {canShuffle && (
                          <Button variant="ghost" size="sm" className="px-2" title="Trộn lại phương án câu này" onClick={() => reshuffleOptions(q.id)}>
                            <Shuffle aria-hidden className="size-4" />
                          </Button>
                        )}
                        <Button variant="ghost" size="sm" className="px-2" title="Sửa / thay câu này chỉ cho mã đề này (đổi số liệu, thay câu tương đương) — đề gốc không đổi" onClick={() => setEditing(structuredClone(q))}>
                          <PencilLine aria-hidden className="size-4" /> <span className="hidden md:inline">{rep ? 'Sửa' : 'Thay câu'}</span>
                        </Button>
                        {rep && (
                          <Button variant="ghost" size="sm" className="px-2" title="Bỏ câu sửa riêng — dùng lại câu của đề gốc" onClick={() => dropReplace(q.id)}>
                            <Undo2 aria-hidden className="size-4" />
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </Fragment>
            ))}
          </ol>
        </section>
      )}

      {(dirty || saved.length > 0) && (
        <div className={cn('sticky bottom-0 z-20 -mx-4 border-t border-ivory-300 bg-ivory-50/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8', !dirty && 'hidden')}>
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 text-[13px] text-muted">Mã đề có thay đổi chưa lưu</p>
            <Button variant="ghost" size="sm" onClick={() => (setCodes(saved), setSel(saved[0]?.code ?? null), setGen(!saved.length))}>
              Bỏ thay đổi
            </Button>
            <Button size="sm" loading={update.isPending} onClick={save}>
              <Save aria-hidden className="size-4" /> Lưu mã đề
            </Button>
          </div>
        </div>
      )}

      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        size="lg"
        title={editing && cur ? `Sửa riêng câu ${nums.get(editing.id)} — mã ${cur.code}` : ''}
        description="Chỉ mã đề này đổi; đề gốc và các mã khác giữ nguyên. Điểm của câu giữ như đề gốc."
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Huỷ
            </Button>
            <Button onClick={() => editing && saveReplace(editing)}>Xong</Button>
          </>
        }
      >
        {editing && (
          <ol className="list-none">
            <QuestionCard
              q={editing}
              index={0}
              count={1}
              bare
              label={`Câu ${nums.get(editing.id) ?? ''}`}
              onChange={setEditing}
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
    </div>
  );
}

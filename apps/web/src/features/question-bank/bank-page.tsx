'use client';

import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { FileUp, Layers, Library, PencilLine, Plus, Table2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { BANK_LEVEL_INFO, BANK_LEVELS, BANK_NO_TOPIC, LIB_GRADES, QUESTION_TYPES, type AssessmentQuestion, type BankLevel } from '@teacheros/shared';
import { Button, buttonClass } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { Pagination, SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { blankQuestion, ImportDialog, QuestionCard } from '@/features/assignments/question-editor';
import { errMsg } from '@/features/assignments/shared-ui';
import { cn } from '@/lib/cn';
import { useAddToBank, useBank, useBankFacets, useBulkBank, useRenameTopic, useRestoreBank, useUpdateBankItem, type BankFacets, type BankItem, type BankQuery } from './api';
import { addedMessage, BankFilters, BankItemMeta, emptyMeta, LEVEL_STYLE, metaBody, MetaFields, QuestionWithKey, SaveToBankDialog, splitTags, type MetaValue } from './bank-parts';

/** Bảng chủ đề × mức độ: nhìn ra chỗ còn thiếu câu; bấm vào ô để lọc. */
function Coverage({ facets, grade, onPick }: { facets: BankFacets; grade?: number; onPick: (topic: string, level?: BankLevel) => void }) {
  const [rename, setRename] = useState<string | null>(null);
  const rows = useMemo(() => {
    const m = new Map<string, Record<BankLevel, number>>();
    for (const c of facets.cells) {
      if (grade && c.gradeLevel !== grade) continue;
      const k = c.topic ?? '-';
      const r = m.get(k) ?? { NB: 0, TH: 0, VD: 0, VDC: 0 };
      r[c.level] += c.count;
      m.set(k, r);
    }
    return [...m].sort((a, b) => (a[0] === '-' ? 1 : b[0] === '-' ? -1 : a[0].localeCompare(b[0], 'vi', { numeric: true })));
  }, [facets, grade]);
  return (
    <>
      <div className="relative overflow-x-auto rounded-sm border border-ivory-300 bg-white">
        <table className="w-full min-w-[520px] text-left text-[13.5px]">
          <thead>
            <tr className="border-b border-ivory-300 text-[12.5px] text-muted">
              <th scope="col" className="px-3 py-2 font-medium">
                Chủ đề
              </th>
              {BANK_LEVELS.map((l) => (
                <th key={l} scope="col" className="px-2 py-2 text-center font-medium">
                  {BANK_LEVEL_INFO[l].name}
                </th>
              ))}
              <th scope="col" className="px-2 py-2 text-center font-medium">
                Tổng
              </th>
              <th scope="col" className="w-10">
                <span className="sr-only">Đổi tên</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ivory-200">
            {rows.map(([t, r]) => (
              <tr key={t}>
                <th scope="row" className="max-w-64 px-3 py-1.5 font-normal">
                  <button type="button" onClick={() => onPick(t)} className={cn('block max-w-full truncate text-left hover:underline', t === '-' && 'italic text-muted')}>
                    {t === '-' ? BANK_NO_TOPIC : t}
                  </button>
                </th>
                {BANK_LEVELS.map((l) => (
                  <td key={l} className="px-2 py-1.5 text-center">
                    {r[l] ? (
                      <button type="button" onClick={() => onPick(t, l)} className={cn('tabular min-w-9 rounded-xs border px-2 py-0.5 font-semibold hover:underline', LEVEL_STYLE[l].chip)}>
                        {r[l]}
                      </button>
                    ) : (
                      <span className="text-subtle" title="Chưa có câu nào">
                        0
                      </span>
                    )}
                  </td>
                ))}
                <td className="tabular px-2 py-1.5 text-center font-semibold">{r.NB + r.TH + r.VD + r.VDC}</td>
                <td className="pr-2">
                  {t !== '-' && (
                    <Button size="sm" variant="ghost" className="px-2" aria-label={`Đổi tên chủ đề ${t}`} title="Đổi tên hoặc gộp chủ đề" onClick={() => setRename(t)}>
                      <PencilLine aria-hidden className="size-3.5" />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Dialog open={rename !== null} onClose={() => setRename(null)} size="sm" title="Đổi tên chủ đề" description="Nhập tên của một chủ đề đã có để gộp hai chủ đề làm một.">
        {rename !== null && <RenameForm from={rename} grade={grade} onDone={() => setRename(null)} />}
      </Dialog>
    </>
  );
}

function RenameForm({ from, grade, onDone }: { from: string; grade?: number; onDone: () => void }) {
  const [to, setTo] = useState(from);
  const m = useRenameTopic();
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          const r = await m.mutateAsync({ from, to, gradeLevel: grade });
          toast.success(`Đã đổi chủ đề của ${r.count} câu`);
          onDone();
        } catch (err) {
          toast.error(errMsg(err, 'Không đổi được tên'));
        }
      }}
    >
      <Field label="Tên mới">{(p) => <Input {...p} autoFocus value={to} maxLength={120} onChange={(e) => setTo(e.target.value)} />}</Field>
      <Button type="submit" loading={m.isPending} disabled={!to.trim() || to.trim() === from}>
        Đổi tên
      </Button>
    </form>
  );
}

/** Soạn câu mới hoặc sửa một câu đã có. */
function EditItem({ item, onClose, facets }: { item: BankItem | null; onClose: () => void; facets?: BankFacets }) {
  const add = useAddToBank();
  const update = useUpdateBankItem();
  const [q, setQ] = useState<AssessmentQuestion>(() => item?.question ?? blankQuestion('SINGLE_CHOICE'));
  const [meta, setMeta] = useState<MetaValue>(() =>
    item ? { level: item.level, gradeLevel: item.gradeLevel ? String(item.gradeLevel) : '', topic: item.topic ?? '', subject: item.subject, tags: item.tags.join(', ') } : emptyMeta,
  );
  const save = async (more: boolean) => {
    try {
      if (item) {
        await update.mutateAsync({ id: item.id, question: q, ...metaBody(meta) });
        toast.success('Đã lưu câu hỏi');
        onClose();
      } else {
        const r = await add.mutateAsync({ questions: [q], ...metaBody(meta) });
        addedMessage(r);
        if (!r.added) return;
        if (more) setQ({ ...blankQuestion(q.type), points: q.points } as AssessmentQuestion);
        else onClose();
      }
    } catch (e) {
      toast.error(errMsg(e, 'Không lưu được câu hỏi'));
    }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <ul className="min-w-0">
        <QuestionCard q={q} index={0} count={1} bare label={item ? 'Nội dung câu' : 'Câu mới'} onChange={setQ} onMove={() => {}} onMoveTo={() => {}} onDragStart={() => {}} dragging={false} onCopy={() => {}} onRemove={() => {}} />
      </ul>
      <div className="min-w-0">
        <MetaFields value={meta} onChange={setMeta} facets={facets} />
        {item && item.usedCount > 0 && <p className="mt-3 rounded-xs bg-ivory-100 px-3 py-2 text-[12.5px] text-muted">Câu đã được dùng {item.usedCount} lần. Sửa ở đây không làm thay đổi các đề đã tạo.</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          <Button loading={add.isPending || update.isPending} onClick={() => save(false)}>
            {item ? 'Lưu thay đổi' : 'Thêm vào ngân hàng'}
          </Button>
          {!item && (
            <Button variant="secondary" disabled={add.isPending} onClick={() => save(true)}>
              Thêm và soạn câu tiếp
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function BulkForm({ ids, onDone }: { ids: string[]; onDone: () => void }) {
  const bulk = useBulkBank();
  const [v, setV] = useState({ level: '', grade: '', topic: '', tags: '' });
  const body = {
    ids,
    ...(v.level ? { level: v.level as BankLevel } : {}),
    ...(v.grade ? { gradeLevel: v.grade === '-' ? null : Number(v.grade) } : {}),
    ...(v.topic.trim() ? { topic: v.topic.trim() } : {}),
    ...(v.tags.trim() ? { addTags: splitTags(v.tags) } : {}),
  };
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          const r = await bulk.mutateAsync(body);
          toast.success(`Đã phân loại lại ${r.count} câu`);
          onDone();
        } catch (err) {
          toast.error(errMsg(err, 'Không cập nhật được'));
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Mức độ">
          {(p) => (
            <Select {...p} value={v.level} onChange={(e) => setV({ ...v, level: e.target.value })}>
              <option value="">Giữ nguyên</option>
              {BANK_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {BANK_LEVEL_INFO[l].name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Khối lớp">
          {(p) => (
            <Select {...p} value={v.grade} onChange={(e) => setV({ ...v, grade: e.target.value })}>
              <option value="">Giữ nguyên</option>
              <option value="-">Không phân khối</option>
              {LIB_GRADES.map((g) => (
                <option key={g} value={g}>
                  Khối {g}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field label="Chủ đề" hint="Để trống = giữ nguyên chủ đề của từng câu.">
        {(p) => <Input {...p} value={v.topic} maxLength={120} onChange={(e) => setV({ ...v, topic: e.target.value })} />}
      </Field>
      <Field label="Thêm thẻ" hint="Thẻ cũ vẫn được giữ. Cách nhau bằng dấu phẩy.">
        {(p) => <Input {...p} value={v.tags} onChange={(e) => setV({ ...v, tags: e.target.value })} />}
      </Field>
      <Button type="submit" loading={bulk.isPending} disabled={Object.keys(body).length < 2}>
        Áp dụng cho {ids.length} câu
      </Button>
    </form>
  );
}

export function QuestionBankPage() {
  const [q, setQ] = useState<BankQuery>({ sort: 'new', page: 1, pageSize: 20 });
  const dq = useDeferredValue(q);
  const list = useBank(dq);
  const facets = useBankFacets();
  const bulk = useBulkBank();
  const restore = useRestoreBank();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState<BankItem | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState<AssessmentQuestion[] | null>(null);
  const [classify, setClassify] = useState(false);
  const [removing, setRemoving] = useState<string[] | null>(null);

  const cells = facets.data?.cells ?? [];
  const total = cells.reduce((t, c) => t + c.count, 0);
  const noTopic = cells.filter((c) => !c.topic).reduce((t, c) => t + c.count, 0);
  const levelTotal = (l: BankLevel) => cells.filter((c) => c.level === l).reduce((t, c) => t + c.count, 0);
  const items = list.data?.items ?? [];
  const allOnPage = items.length > 0 && items.every((i) => sel.has(i.id));
  const change = (next: BankQuery) => {
    setQ(next);
    setSel(new Set());
  };

  const remove = async () => {
    const ids = removing!;
    try {
      const r = await bulk.mutateAsync({ ids, remove: true });
      setRemoving(null);
      setSel(new Set());
      toast.success(`Đã xóa ${r.count} câu khỏi ngân hàng`, {
        duration: 10_000,
        action: { label: 'Hoàn tác', onClick: () => restore.mutate(ids, { onSuccess: (x) => toast.success(`Đã khôi phục ${x.count} câu`), onError: (e) => toast.error(errMsg(e, 'Không khôi phục được')) }) },
      });
    } catch (e) {
      toast.error(errMsg(e, 'Không xóa được'));
    }
  };

  return (
    <div>
      <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-7 text-ivory-50 sm:px-8">
        <div className="relative flex flex-wrap items-end gap-x-10 gap-y-6">
          <div className="min-w-0 flex-1 basis-80">
            <h1 className="font-serif text-[28px] font-semibold leading-9">Ngân hàng câu hỏi</h1>
            <p className="mt-1.5 max-w-xl text-[14.5px] text-ivory-50/80">Soạn một lần, dùng nhiều năm: phân loại theo bài và mức độ, rồi rút ngẫu nhiên thành đề đúng ma trận.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/teacher/question-bank/matrix" className="inline-flex h-10 items-center gap-2 rounded-xs bg-sun-500 px-4 text-[14px] font-semibold text-navy-950 hover:bg-sun-100">
                <Table2 aria-hidden className="size-4" /> Tạo đề từ ma trận
              </Link>
              <Button variant="secondary" onClick={() => setEdit('new')}>
                <Plus aria-hidden className="size-4" /> Soạn câu mới
              </Button>
              <Button variant="secondary" onClick={() => setImporting(true)}>
                <FileUp aria-hidden className="size-4" /> Nhập từ Word
              </Button>
            </div>
          </div>
          {total > 0 && (
            <div className="w-full max-w-sm">
              <p className="text-[14px]">
                <b className="tabular font-serif text-[30px] leading-none">{total}</b> câu trong ngân hàng
              </p>
              <div aria-hidden className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
                {BANK_LEVELS.map((l) => levelTotal(l) > 0 && <span key={l} className={LEVEL_STYLE[l].bar} style={{ flexGrow: levelTotal(l) }} />)}
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-ivory-50/85">
                {BANK_LEVELS.map((l) => (
                  <li key={l} className="inline-flex items-center gap-1.5">
                    <span aria-hidden className={cn('size-2 rounded-full', LEVEL_STYLE[l].bar)} /> {BANK_LEVEL_INFO[l].name} {levelTotal(l)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {facets.isSuccess && total === 0 ? (
        <section className="mt-8">
          <SectionRule title="Bắt đầu thế nào?" />
          <div className="grid gap-4 md:grid-cols-3">
            {[
              { t: 'Lấy từ đề đã có', d: 'Mở một bài kiểm tra, vào thẻ Câu hỏi và bấm “Lưu vào ngân hàng”.', a: <Link href="/teacher/assignments" className={buttonClass('secondary', 'sm')}>Mở danh sách bài kiểm tra</Link> },
              { t: 'Nhập file Word', d: 'Nhận đủ 6 dạng câu kèm đáp án; câu trùng được tự động bỏ qua.', a: <Button size="sm" variant="secondary" onClick={() => setImporting(true)}>Chọn file</Button> },
              { t: 'Soạn từng câu', d: 'Có hình ảnh, giải thích, phân loại theo bài và mức độ.', a: <Button size="sm" variant="secondary" onClick={() => setEdit('new')}>Soạn câu đầu tiên</Button> },
            ].map((x) => (
              <div key={x.t} className="flex flex-col items-start gap-2 rounded-sm border border-ivory-300 bg-white p-4">
                <h3 className="font-serif text-[17px] font-semibold text-navy-900">{x.t}</h3>
                <p className="flex-1 text-[13.5px] text-muted">{x.d}</p>
                {x.a}
              </div>
            ))}
          </div>
        </section>
      ) : (
        <>
          {facets.data && total > 0 && (
            <details className="group mt-6" open={total > 0 && cells.some((c) => c.topic)}>
              <summary className="mb-2 flex cursor-pointer items-center gap-2 text-[14px] font-medium text-navy-900">
                <Layers aria-hidden className="size-4" /> Độ phủ theo chủ đề và mức độ{q.gradeLevel ? ` (khối ${q.gradeLevel})` : ''}
              </summary>
              <Coverage facets={facets.data} grade={q.gradeLevel} onPick={(topic, level) => change({ ...q, topic, level, page: 1 })} />
            </details>
          )}
          {noTopic > 0 && q.topic !== '-' && (
            <p className="mt-3 flex flex-wrap items-center gap-2 rounded-xs bg-warning-soft px-3 py-2 text-[13px] text-warning">
              {noTopic} câu chưa phân chủ đề nên chưa rút được theo từng bài.
              <button type="button" className="font-semibold underline" onClick={() => change({ sort: q.sort, page: 1, pageSize: q.pageSize, topic: '-' })}>
                Xem và phân loại
              </button>
            </p>
          )}

          <section className="mt-8">
            <SectionRule title="Câu hỏi" aside={list.data ? `${list.data.meta.total} câu` : undefined} />
            <BankFilters q={q} onChange={change} facets={facets.data} />
            <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-navy-700"
                  checked={allOnPage}
                  disabled={!items.length}
                  onChange={() =>
                    setSel((s) => {
                      const n = new Set(s);
                      items.forEach((i) => (allOnPage ? n.delete(i.id) : n.add(i.id)));
                      return n;
                    })
                  }
                />
                Chọn cả trang
              </label>
              {sel.size > 0 && (
                <>
                  <span className="text-muted">· đã chọn {sel.size}</span>
                  <Button size="sm" variant="secondary" onClick={() => setClassify(true)}>
                    <PencilLine aria-hidden className="size-4" /> Phân loại lại
                  </Button>
                  <Button size="sm" variant="ghost" className="text-critical" onClick={() => setRemoving([...sel])}>
                    <Trash2 aria-hidden className="size-4" /> Xóa
                  </Button>
                </>
              )}
              <Select aria-label="Sắp xếp" className="ml-auto !h-9 !w-auto" value={q.sort} onChange={(e) => change({ ...q, sort: e.target.value as BankQuery['sort'], page: 1 })}>
                <option value="new">Mới thêm trước</option>
                <option value="unused">Ít dùng trước</option>
                <option value="used">Dùng nhiều trước</option>
              </Select>
            </div>

            {list.isError && <ErrorState className="mt-4" error={list.error} onRetry={() => list.refetch()} />}
            {list.isPending && <ListSkeleton rows={6} />}
            {list.isSuccess && !items.length && <EmptyState className="mt-4" icon={<Library aria-hidden />} title="Không có câu nào khớp bộ lọc" description="Thử bỏ bớt điều kiện lọc." />}
            <ul className={cn('mt-3 space-y-3 transition-opacity', list.isPlaceholderData && 'opacity-60')}>
              {items.map((it) => (
                <li key={it.id} className={cn('flex gap-3 rounded-sm border bg-white p-3 sm:p-4', sel.has(it.id) ? 'border-navy-700' : 'border-ivory-300')}>
                  <input
                    type="checkbox"
                    className="mt-1 size-4 shrink-0 accent-navy-700"
                    aria-label={`Chọn câu: ${it.question.prompt.slice(0, 80)}`}
                    checked={sel.has(it.id)}
                    onChange={() =>
                      setSel((s) => {
                        const n = new Set(s);
                        if (!n.delete(it.id)) n.add(it.id);
                        return n;
                      })
                    }
                  />
                  <div className="min-w-0 flex-1">
                    <QuestionWithKey q={it.question} />
                    <div className="mt-3 flex flex-wrap items-end gap-2">
                      <div className="min-w-0 flex-1 basis-60">
                        <BankItemMeta it={it} onTag={(tag) => change({ ...q, tag, page: 1 })} />
                        {it.source && <p className="mt-1 truncate text-[12px] text-subtle">Lấy từ: {it.source}</p>}
                      </div>
                      <div className="ml-auto flex gap-1">
                        <Button size="sm" variant="secondary" onClick={() => setEdit(it)}>
                          <PencilLine aria-hidden className="size-4" /> Sửa
                        </Button>
                        <Button size="sm" variant="ghost" className="px-2 text-critical" aria-label="Xóa câu" onClick={() => setRemoving([it.id])}>
                          <Trash2 aria-hidden className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            {list.data && items.length > 0 && <Pagination {...list.data.meta} onChange={(page) => setQ({ ...q, page })} />}
          </section>
        </>
      )}

      <Dialog open={edit !== null} onClose={() => setEdit(null)} size="xl" title={edit === 'new' ? 'Soạn câu mới' : 'Sửa câu hỏi'} description={`Chọn một trong ${QUESTION_TYPES.length} dạng câu, soạn nội dung và đáp án, rồi phân loại.`}>
        {edit !== null && <EditItem key={edit === 'new' ? 'new' : edit.id} item={edit === 'new' ? null : edit} onClose={() => setEdit(null)} facets={facets.data} />}
      </Dialog>
      <ImportDialog quiet open={importing} onClose={() => setImporting(false)} onImport={(qs) => setImported(qs)} />
      <SaveToBankDialog open={imported !== null} onClose={() => setImported(null)} questions={imported ?? []} initial={{ gradeLevel: q.gradeLevel ? String(q.gradeLevel) : '' }} />
      <Dialog open={classify} onClose={() => setClassify(false)} title={`Phân loại lại ${sel.size} câu`} description="Chỉ những mục được điền mới thay đổi.">
        <BulkForm
          ids={[...sel]}
          onDone={() => {
            setClassify(false);
            setSel(new Set());
          }}
        />
      </Dialog>
      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={remove}
        loading={bulk.isPending}
        tone="danger"
        title={`Xóa ${removing?.length ?? 0} câu khỏi ngân hàng?`}
        confirmLabel="Xóa"
        description="Các đề đã dùng những câu này không bị ảnh hưởng. Có thể hoàn tác ngay sau khi xóa."
      />
    </div>
  );
}

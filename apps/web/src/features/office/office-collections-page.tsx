'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BellRing, Download, Plus, Printer, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader, Table, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useClasses } from '@/features/classes/api';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { type CollectionDetail, collectionKey, type CollectionItem, type CollectionRow, type MarkState, useCollection, useCollections, useDesk } from './desk-api';
import { download, errText, PhoneLink, plain, printTable, RowActions, RowButton } from './desk-ui';
import { dmy, todayVN } from './office-lib';

const SAMPLES: Record<string, string[]> = {
  'Hồ sơ nhập học': ['Giấy khai sinh', 'Học bạ', 'Ảnh thẻ', 'Đơn xin nhập học', 'Thẻ BHYT'],
  'Bảo hiểm y tế': ['Tờ khai', 'Tiền đóng'],
  'Hồ sơ xét tốt nghiệp': ['Giấy khai sinh', 'Học bạ', 'Giấy tờ ưu tiên'],
};
type Draft = { title: string; items: { id?: string; name: string }[]; classIds: string[]; dueDate: string };

export function OfficeCollectionsPage() {
  const q = useCollections();
  const router = useRouter();
  const [form, setForm] = useState<{ row?: CollectionRow; draft: Draft } | null>(null);
  const [removing, setRemoving] = useState<CollectionRow | null>(null);
  const desk = useDesk();
  const blank: Draft = { title: '', items: [{ name: '' }], classIds: [], dueDate: '' };
  const today = todayVN();
  const run = async (path: string, method: 'POST' | 'DELETE', body: unknown, ok: string) => {
    try {
      await desk.mutateAsync({ path, method, body });
      toast.success(ok);
    } catch (e) {
      toast.error(errText(e, 'Không lưu được'));
    }
    setRemoving(null);
  };
  return (
    <div>
      <PageHeader
        eyebrow="Giáo vụ"
        title="Thu hồ sơ"
        description="Mỗi đợt thu là một bảng tên học sinh và các loại giấy tờ. Đánh dấu em nào đã nộp, lọc ra em còn thiếu để nhắc."
        actions={
          <Button onClick={() => setForm({ draft: blank })}>
            <Plus aria-hidden className="size-4" /> Tạo đợt thu
          </Button>
        }
      />
      <div className="mt-6">
        {q.isPending && <ListSkeleton rows={5} />}
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {q.data && !q.data.length && <EmptyState title="Chưa có đợt thu nào" description="Dùng cho hồ sơ nhập học, bảo hiểm y tế, ảnh thẻ, học bạ, phiếu đăng ký." />}
        {q.data && q.data.length > 0 && (
          <Table grid>
            <thead>
              <tr>
                <Th>Đợt thu</Th>
                <Th>Giấy tờ</Th>
                <Th>Đã nộp đủ</Th>
                <Th>Hạn nộp</Th>
                <Th>Thao tác</Th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((c) => (
                <tr key={c.id}>
                  <Td>
                    <Link href={`/office/collections/${c.id}`} className="font-medium text-navy-700 hover:underline">
                      {c.title}
                    </Link>
                    <span className="block text-[13px] text-muted">{c.classIds.length} lớp</span>
                  </Td>
                  <Td className="text-[13px]">{c.items.map((i) => i.name).join(', ')}</Td>
                  <Td>
                    <span className="tabular font-semibold">
                      {c.complete}/{c.students}
                    </span>{' '}
                    em
                  </Td>
                  <Td>
                    {c.closed ? (
                      <Badge>Đã khóa</Badge>
                    ) : c.dueDate ? (
                      <Badge tone={c.complete >= c.students ? 'positive' : c.dueDate < today ? 'critical' : 'neutral'}>
                        {c.dueDate < today && c.complete < c.students ? 'Quá hạn ' : ''}
                        {dmy(c.dueDate)}
                      </Badge>
                    ) : (
                      <span className="text-muted">Không đặt hạn</span>
                    )}
                  </Td>
                  <Td>
                    <RowActions>
                      <RowButton onClick={() => setForm({ row: c, draft: { title: c.title, items: c.items, classIds: c.classIds, dueDate: c.dueDate ?? '' } })}>Sửa</RowButton>
                      <RowButton onClick={() => setForm({ draft: { title: `${c.title} (mới)`, items: c.items.map((i) => ({ name: i.name })), classIds: c.classIds, dueDate: '' } })}>Tạo đợt giống vậy</RowButton>
                      <RowButton onClick={() => run(`/collections/${c.id}/state`, 'POST', { action: c.closed ? 'open' : 'close' }, c.closed ? 'Đã mở lại' : 'Đã khóa đợt thu')}>{c.closed ? 'Mở lại' : 'Khóa'}</RowButton>
                      <RowButton danger onClick={() => setRemoving(c)}>
                        Xóa
                      </RowButton>
                    </RowActions>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
      {form && <CollectionForm row={form.row} draft={form.draft} onClose={() => setForm(null)} onSaved={(id) => (form.row ? setForm(null) : router.push(`/office/collections/${id}`))} />}
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => run(`/collections/${removing!.id}`, 'DELETE', undefined, 'Đã xóa đợt thu')}
        loading={desk.isPending}
        tone="danger"
        title="Xóa đợt thu?"
        confirmLabel="Xóa"
        description={removing && `“${removing.title}” và toàn bộ dấu đã nộp sẽ mất, không lấy lại được. Muốn giữ để tra cứu thì bấm Khóa.`}
      />
    </div>
  );
}

function CollectionForm({ row, draft, onClose, onSaved }: { row?: CollectionRow; draft: Draft; onClose: () => void; onSaved: (id: string) => void }) {
  const [f, setF] = useState(draft);
  const [error, setError] = useState('');
  const classes = useClasses();
  const desk = useDesk();
  const options = (classes.data?.items ?? []).filter((c) => c.academicYear.isCurrent || draft.classIds.includes(c.id));
  const grades = [...new Set(options.map((c) => c.gradeLevel))].sort((a, b) => a - b);
  const lost = row ? row.items.filter((i) => !f.items.some((x) => x.id === i.id)) : [];
  const toggle = (ids: string[], on: boolean) => setF((v) => ({ ...v, classIds: on ? [...new Set([...v.classIds, ...ids])] : v.classIds.filter((x) => !ids.includes(x)) }));
  const save = async () => {
    setError('');
    const items = f.items.map((i) => ({ ...i, name: i.name.trim() })).filter((i) => i.name);
    if (f.title.trim().length < 2) return setError('Đặt tên cho đợt thu.');
    if (!items.length) return setError('Thêm ít nhất một loại giấy tờ.');
    if (!f.classIds.length) return setError('Chọn ít nhất một lớp.');
    try {
      const r = await desk.mutateAsync({ path: row ? `/collections/${row.id}` : '/collections', method: row ? 'PUT' : 'POST', body: { title: f.title, items, classIds: f.classIds, dueDate: f.dueDate || null } });
      toast.success('Đã lưu đợt thu');
      onSaved(r.id as string);
    } catch (e) {
      setError(errText(e, 'Không lưu được'));
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!desk.isPending}
      title={row ? 'Sửa đợt thu' : 'Tạo đợt thu'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={save} loading={desk.isPending}>
            Lưu
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {!row && !f.title && (
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="text-muted">Dùng mẫu:</span>
            {Object.entries(SAMPLES).map(([title, items]) => (
              <button key={title} type="button" onClick={() => setF((v) => ({ ...v, title, items: items.map((name) => ({ name })) }))} className="min-h-8 rounded-full border border-ivory-300 bg-white px-3 hover:border-navy-300">
                {title}
              </button>
            ))}
          </div>
        )}
        <Field label="Tên đợt thu" required>
          {(p) => <Input {...p} value={f.title} maxLength={150} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="VD: Hồ sơ nhập học lớp 6" />}
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Giấy tờ cần nộp</legend>
          <div className="grid gap-2">
            {f.items.map((it, i) => (
              <div key={it.id ?? `new-${i}`} className="flex gap-2">
                <Input aria-label={`Giấy tờ ${i + 1}`} value={it.name} maxLength={60} onChange={(e) => setF({ ...f, items: f.items.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
                <button type="button" aria-label={`Bỏ ${it.name || `giấy tờ ${i + 1}`}`} disabled={f.items.length === 1} onClick={() => setF({ ...f, items: f.items.filter((_, k) => k !== i) })} className="grid size-10 shrink-0 place-items-center rounded-xs text-muted hover:bg-ivory-100 disabled:opacity-40">
                  <X aria-hidden className="size-4" />
                </button>
              </div>
            ))}
          </div>
          {f.items.length < 15 && (
            <Button variant="link" size="sm" className="mt-2 text-[13px]" onClick={() => setF({ ...f, items: [...f.items, { name: '' }] })}>
              <Plus aria-hidden className="size-4" /> Thêm loại
            </Button>
          )}
          {lost.length > 0 && <p className="mt-2 text-[13px] text-critical">Lưu lại sẽ mất dấu đã nộp của: {lost.map((i) => i.name).join(', ')}.</p>}
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Lớp</legend>
          {classes.isError && <p className="text-[13px] text-critical">Không tải được danh sách lớp.</p>}
          {classes.data && !options.length && <p className="text-[13px] text-muted">Năm học hiện hành chưa có lớp nào.</p>}
          <div className="grid gap-3">
            {grades.map((g) => {
              const ids = options.filter((c) => c.gradeLevel === g).map((c) => c.id);
              const on = ids.every((x) => f.classIds.includes(x));
              return (
                <div key={g} className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => toggle(ids, !on)} className="min-h-9 w-20 text-left text-[13px] text-navy-700 hover:underline">
                    {on ? 'Bỏ' : 'Cả'} khối {g}
                  </button>
                  {options
                    .filter((c) => c.gradeLevel === g)
                    .map((c) => (
                      <button key={c.id} type="button" aria-pressed={f.classIds.includes(c.id)} onClick={() => toggle([c.id], !f.classIds.includes(c.id))} className={cn('min-h-9 rounded-full border px-3 text-[13px]', f.classIds.includes(c.id) ? 'border-navy-900 bg-navy-900 text-white' : 'border-ivory-300 bg-white hover:border-navy-300')}>
                        {c.name}
                      </button>
                    ))}
                </div>
              );
            })}
          </div>
        </fieldset>
        <Field label="Hạn nộp">{(p) => <Input {...p} type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} className="!w-48" />}</Field>
        {error && (
          <p role="alert" className="text-sm text-critical">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

const NEXT: Record<string, MarkState | 'NONE'> = { NONE: 'DONE', DONE: 'EXEMPT', EXEMPT: 'NONE' };
const missing = (d: CollectionDetail, s: CollectionDetail['students'][number]) => d.items.filter((i) => !s.marks[i.id]);

export function OfficeCollectionPage({ id }: { id: string }) {
  const q = useCollection(id);
  return (
    <div>
      <Link href="/office/collections" className="mb-4 inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Các đợt thu
      </Link>
      {q.isPending && <ListSkeleton rows={8} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.data && <Detail d={q.data} />}
    </div>
  );
}

function Detail({ d }: { d: CollectionDetail }) {
  const qc = useQueryClient();
  const desk = useDesk();
  const [classId, setClassId] = useState('');
  const [show, setShow] = useState('all');
  const [term, setTerm] = useState('');
  const [bulk, setBulk] = useState<CollectionItem | null>(null);
  const [asking, setAsking] = useState(false);
  // Bấm nhanh nhiều ô: gửi lần lượt để lần bấm sau luôn thắng
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);

  const words = plain(term).split(/\s+/).filter(Boolean);
  const scoped = d.students.filter((s) => !classId || s.classId === classId);
  const lacking = scoped.filter((s) => missing(d, s).length);
  const rows = scoped.filter((s) => {
    const miss = missing(d, s);
    if (show === 'miss' && !miss.length) return false;
    if (show === 'full' && miss.length) return false;
    if (d.items.some((i) => i.id === show) && s.marks[show]) return false;
    const text = plain(`${s.fullName} ${s.studentCode}`);
    return words.every((w) => text.includes(w));
  });
  const classes = [...new Map(d.students.map((s) => [s.classId, s.className])).entries()];

  const mark = (ids: string[], itemId: string, state: MarkState | 'NONE') => {
    const set = new Set(ids);
    void qc.cancelQueries({ queryKey: collectionKey(d.id) });
    qc.setQueryData<CollectionDetail>(collectionKey(d.id), (old) => {
      if (!old) return old;
      return {
        ...old,
        students: old.students.map((s) => {
          if (!set.has(s.id)) return s;
          const marks = { ...s.marks };
          if (state === 'NONE') delete marks[itemId];
          else marks[itemId] = state;
          return { ...s, marks };
        }),
      };
    });
    waiting.current++;
    queue.current = queue.current
      .then(() => api(`/office/collections/${d.id}/marks`, { method: 'POST', body: { studentIds: ids, itemId, state } }))
      .catch((e) => {
        toast.error(errText(e, 'Mất kết nối, dấu vừa rồi chưa được lưu'));
        void qc.invalidateQueries({ queryKey: collectionKey(d.id) });
      })
      .finally(() => {
        // Lưu xong hết mới cập nhật số liệu ở trang danh sách
        if (--waiting.current === 0) void qc.invalidateQueries({ queryKey: ['office', 'collections'], exact: true });
      });
  };
  const remind = async () => {
    try {
      const r = await desk.mutateAsync({ path: `/collections/${d.id}/remind`, method: 'POST', body: classId ? { classId } : {} });
      toast.success(`Đã nhắc ${r.sent as number} em`);
    } catch (e) {
      toast.error(errText(e, 'Không gửi được'));
    }
    setAsking(false);
  };
  const print = () => {
    const list = rows.filter((s) => missing(d, s).length);
    void printTable({
      title: 'Danh sách còn thiếu hồ sơ',
      sub: `${d.title}${classId ? `, lớp ${classes.find(([x]) => x === classId)?.[1]}` : ''}`,
      head: ['STT', 'Họ và tên', 'Lớp', 'Còn thiếu', 'Ghi chú'],
      rows: list.map((s, i) => [i + 1, s.fullName, s.className, missing(d, s).map((x) => x.name).join(', '), '']),
      foot: `Tổng số: ${list.length} em.${d.dueDate ? ` Hạn nộp ${dmy(d.dueDate)}.` : ''}`,
    });
  };
  const blanks = bulk ? rows.filter((s) => !s.marks[bulk.id]) : [];

  return (
    <div>
      <PageHeader
        title={d.title}
        description={
          <>
            {scoped.length - lacking.length}/{scoped.length} em đã nộp đủ.
            {d.dueDate && ` Hạn nộp ${dmy(d.dueDate)}.`} {d.closed ? 'Đợt thu đã khóa, chỉ xem.' : 'Bấm vào ô: một lần là đã nộp, hai lần là được miễn, ba lần là bỏ dấu.'}
          </>
        }
        actions={
          <>
            <Button variant="secondary" disabled={!lacking.length} onClick={print}>
              <Printer aria-hidden className="size-4" /> In danh sách thiếu
            </Button>
            <Button variant="secondary" onClick={() => void queue.current.then(() => download(`/office/collections/${d.id}/export`, `${d.title}.xlsx`))}>
              <Download aria-hidden className="size-4" /> Tải Excel
            </Button>
            <Button disabled={!lacking.length || d.closed} onClick={() => setAsking(true)}>
              <BellRing aria-hidden className="size-4" /> Nhắc em còn thiếu
            </Button>
          </>
        }
      />
      <div className="my-6 flex flex-wrap gap-2">
        <Select aria-label="Lớp" value={classId} onChange={(e) => setClassId(e.target.value)} className="!w-40">
          <option value="">Tất cả lớp</option>
          {classes.map(([k, name]) => (
            <option key={k} value={k}>
              {name}
            </option>
          ))}
        </Select>
        <Select aria-label="Lọc" value={show} onChange={(e) => setShow(e.target.value)} className="!w-60">
          <option value="all">Tất cả ({scoped.length})</option>
          <option value="miss">Còn thiếu ({lacking.length})</option>
          <option value="full">Đã nộp đủ ({scoped.length - lacking.length})</option>
          {d.items.length > 1 &&
            d.items.map((i) => (
              <option key={i.id} value={i.id}>
                Thiếu {i.name} ({scoped.filter((s) => !s.marks[i.id]).length})
              </option>
            ))}
        </Select>
        <Input aria-label="Tìm học sinh" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Tìm tên hoặc mã" className="!w-56" />
      </div>
      {!d.students.length ? (
        <EmptyState title="Các lớp này chưa có học sinh" description="Thêm học sinh ở trang Lớp học, danh sách sẽ tự hiện ở đây." />
      ) : !rows.length ? (
        <p className="text-muted">Không có em nào thuộc nhóm này.</p>
      ) : (
        <Table grid>
          <thead>
            <tr>
              <Th align="center" className="w-12">
                STT
              </Th>
              <Th>Họ và tên</Th>
              <Th>Lớp</Th>
              {d.items.map((i) => (
                <Th key={i.id} align="center">
                  <span className="block">{i.name}</span>
                  {!d.closed && rows.some((s) => !s.marks[i.id]) && (
                    <button type="button" onClick={() => setBulk(i)} className="min-h-7 text-[12px] font-medium normal-case tracking-normal text-navy-700 hover:underline">
                      Tất cả đã nộp
                    </button>
                  )}
                </Th>
              ))}
              <Th>Phụ huynh</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s, i) => (
              <tr key={s.id}>
                <Td align="center" className="tabular text-muted">
                  {i + 1}
                </Td>
                <Td className="font-medium">{s.fullName}</Td>
                <Td>{s.className}</Td>
                {d.items.map((it) => {
                  const st = s.marks[it.id];
                  return (
                    <Td key={it.id} align="center">
                      <button
                        type="button"
                        disabled={d.closed}
                        aria-label={`${s.fullName}, ${it.name}: ${st === 'DONE' ? 'đã nộp' : st === 'EXEMPT' ? 'được miễn' : 'chưa nộp'}`}
                        onClick={() => mark([s.id], it.id, NEXT[st ?? 'NONE'])}
                        className={cn(
                          'min-h-9 min-w-16 rounded-xs border px-2 text-[13px] font-medium',
                          st === 'DONE' ? 'border-positive bg-positive-soft text-positive' : st === 'EXEMPT' ? 'border-ivory-300 bg-ivory-100 text-muted' : 'border-dashed border-navy-300 bg-white text-subtle hover:border-solid',
                        )}
                      >
                        {st === 'DONE' ? 'Đã nộp' : st === 'EXEMPT' ? 'Miễn' : 'Chưa'}
                      </button>
                    </Td>
                  );
                })}
                <Td>{s.guardian ? <PhoneLink phone={s.guardian.phone} name={s.guardian.name || 'phụ huynh'} /> : <span className="text-[13px] text-muted">Chưa có số</span>}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <ConfirmDialog
        open={!!bulk}
        onClose={() => setBulk(null)}
        onConfirm={() => {
          mark(
            blanks.map((s) => s.id),
            bulk!.id,
            'DONE',
          );
          setBulk(null);
        }}
        title={`Đánh dấu ${blanks.length} em đã nộp?`}
        confirmLabel="Đã nộp"
        description={bulk && `${bulk.name}: đánh dấu đã nộp cho ${blanks.length} em đang hiện trên bảng mà chưa có dấu. Em được miễn giữ nguyên.`}
      />
      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={remind}
        loading={desk.isPending}
        title={`Nhắc ${lacking.length} em còn thiếu?`}
        confirmLabel="Gửi nhắc"
        description="Mỗi em nhận thông báo ghi đúng loại giấy tờ mình còn thiếu, trong tài khoản học sinh. Em chưa có tài khoản hoạt động thì không nhận được."
      />
    </div>
  );
}

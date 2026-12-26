'use client';

import { useState } from 'react';
import { Download, Plus, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { PageHeader, SectionRule, Table, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useTeachers } from '@/features/classes/api';
import { cn } from '@/lib/cn';
import { type Book, type DocList, type OfficeDoc, useDesk, useDocs } from './desk-api';
import { download, errText, plain, printTable, RowActions, RowButton, Tabs } from './desk-ui';
import { dmy, todayVN } from './office-lib';

const BOOKS: Record<Book, { label: string; file: string; add: string; no: string; date: string; code: string; party: string; title: string; handler: string; empty: string }> = {
  IN: { label: 'Văn bản đến', file: 'Sổ văn bản đến', add: 'Ghi văn bản đến', no: 'Số đến', date: 'Ngày đến', code: 'Số, ký hiệu văn bản', party: 'Nơi gửi', title: 'Trích yếu nội dung', handler: 'Người xử lý', empty: 'Nhận công văn, quyết định, giấy mời thì ghi vào đây để không bỏ sót hạn.' },
  OUT: { label: 'Văn bản đi', file: 'Sổ văn bản đi', add: 'Lấy số văn bản đi', no: 'Số', date: 'Ngày văn bản', code: 'Ký hiệu đầy đủ', party: 'Nơi nhận', title: 'Trích yếu nội dung', handler: 'Người ký hoặc soạn', empty: 'Mỗi văn bản trường ban hành lấy một số ở đây, số tự tăng trong năm.' },
  PAPER: { label: 'Cấp giấy', file: 'Sổ cấp giấy', add: 'Ghi giấy đã cấp', no: 'Số', date: 'Ngày cấp', code: '', party: 'Cấp cho', title: 'Loại giấy, lý do', handler: 'Người nhận', empty: 'Ghi giấy xác nhận, giấy giới thiệu, bản sao đã cấp để sau này tra lại.' },
};
const PAPERS = ['Giấy xác nhận học sinh', 'Giấy giới thiệu', 'Giấy chuyển trường', 'Bản sao học bạ', 'Giấy chứng nhận tốt nghiệp tạm thời', 'Giấy xác nhận công tác'];
const no = (d: Pick<OfficeDoc, 'number' | 'suffix'>) => `${d.number}${d.suffix}`;
type Show = 'all' | 'todo' | 'late' | 'void';
const PAGE = 100;

export function OfficeDocumentsPage() {
  const thisYear = Number(todayVN().slice(0, 4));
  const [book, setBook] = useState<Book>('IN');
  const [year, setYear] = useState(thisYear);
  const [show, setShow] = useState<Show>('all');
  const [term, setTerm] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [form, setForm] = useState<OfficeDoc | 'new' | null>(null);
  const [asking, setAsking] = useState<{ doc: OfficeDoc; act: 'void' | 'delete' } | null>(null);
  const q = useDocs(book, year);
  const desk = useDesk();
  const b = BOOKS[book];
  const d = q.data && (!q.isPlaceholderData || q.data.items.every((x) => x.kind === book)) ? q.data : undefined;
  const words = plain(term).split(/\s+/).filter(Boolean);
  const isLate = (x: OfficeDoc) => !x.voided && !x.doneOn && !!x.dueDate && x.dueDate < (d?.today ?? '');
  const rows = (d?.items ?? []).filter((x) => {
    if (show === 'todo' && (x.voided || x.doneOn || !x.dueDate)) return false;
    if (show === 'late' && !isLate(x)) return false;
    if (show === 'void' && !x.voided) return false;
    const text = plain([no(x), x.code, x.party, x.title, x.handler, x.note, dmy(x.date)].join(' '));
    return words.every((w) => text.includes(w));
  });

  const act = async (id: string, method: 'PATCH' | 'DELETE', action?: string, done = 'Đã lưu') => {
    try {
      await desk.mutateAsync({ path: `/documents/${id}${method === 'PATCH' ? '/state' : ''}`, method, body: action ? { action } : undefined });
      toast.success(done);
    } catch (e) {
      toast.error(errText(e, 'Không lưu được'));
    }
    setAsking(null);
  };
  const print = () => {
    const list = [...rows].reverse();
    void printTable(
      book === 'IN'
        ? { title: b.file, sub: `Năm ${year}`, head: ['Số đến', 'Ngày đến', 'Nơi gửi', 'Số, ký hiệu', 'Trích yếu', 'Người xử lý', 'Ghi chú'], rows: list.map((x) => [no(x), dmy(x.date), x.party, x.code, x.title, x.handler, x.voided ? 'Đã hủy' : x.note]) }
        : { title: b.file, sub: `Năm ${year}`, head: ['Số', 'Ngày', b.title, b.party, b.handler, 'Ghi chú'], rows: list.map((x) => [x.code || no(x), dmy(x.date), x.title, x.party, x.handler, x.voided ? 'Đã hủy' : x.note]) },
    );
  };

  return (
    <div>
      <PageHeader
        eyebrow="Giáo vụ"
        title="Sổ văn bản"
        description="Văn bản đến, văn bản đi và giấy đã cấp. Mỗi sổ đánh số riêng, sang năm mới bắt đầu lại từ 1."
        actions={
          <Button onClick={() => setForm('new')} disabled={!d}>
            <Plus aria-hidden className="size-4" /> {b.add}
          </Button>
        }
      />
      <Tabs
        label="Sổ"
        value={book}
        onChange={(v) => {
          setBook(v);
          setShow('all');
          setLimit(PAGE);
        }}
        items={(Object.keys(BOOKS) as Book[]).map((k) => [k, BOOKS[k].label] as const)}
      />
      {d && d.due.length > 0 && book !== 'PAPER' && <Due d={d} onDone={(id) => act(id, 'PATCH', 'done', 'Đã ghi xử lý xong')} busy={desk.isPending} />}
      <div className="my-6 flex flex-wrap items-center gap-2">
        <Select aria-label="Năm" value={year} onChange={(e) => (setYear(Number(e.target.value)), setLimit(PAGE))} className="!w-40">
          {Array.from({ length: 6 }, (_, i) => thisYear - i).map((y) => (
            <option key={y} value={y}>
              Năm {y}
            </option>
          ))}
        </Select>
        <Select aria-label="Lọc" value={show} onChange={(e) => setShow(e.target.value as Show)} className="!w-48">
          <option value="all">Tất cả</option>
          {book !== 'PAPER' && <option value="todo">Có hạn, chưa xong</option>}
          {book !== 'PAPER' && <option value="late">Quá hạn</option>}
          <option value="void">Đã hủy số</option>
        </Select>
        <Input aria-label="Tìm trong sổ" value={term} onChange={(e) => (setTerm(e.target.value), setLimit(PAGE))} placeholder="Tìm số, nơi gửi, nội dung" className="!w-64" />
        <Button variant="secondary" disabled={!rows.length} onClick={print}>
          <Printer aria-hidden className="size-4" /> In
        </Button>
        <Button variant="secondary" disabled={!d?.items.length} onClick={() => download(`/office/documents/export?kind=${book}&year=${year}`, `${b.file} ${year}.xlsx`)}>
          <Download aria-hidden className="size-4" /> Tải Excel
        </Button>
      </div>
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !d && <ListSkeleton rows={8} />}
      {d && !d.items.length && <EmptyState title={`Sổ năm ${year} chưa có dòng nào`} description={b.empty} />}
      {d && d.items.length > 0 && !rows.length && <p className="text-muted">Không có dòng nào khớp.</p>}
      {rows.length > 0 && (
        <Table grid>
          <thead>
            <tr>
              <Th align="center">{b.no}</Th>
              <Th>{b.date}</Th>
              {book !== 'PAPER' && <Th>Số, ký hiệu</Th>}
              <Th>{b.title}</Th>
              <Th>{b.party}</Th>
              <Th>{b.handler}</Th>
              {book !== 'PAPER' && <Th>Hạn xử lý</Th>}
              <Th>Thao tác</Th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((x) => (
              <tr key={x.id} className={cn(x.voided && 'text-subtle')}>
                <Td align="center" className="tabular text-base font-semibold">
                  {no(x)}
                </Td>
                <Td className="tabular whitespace-nowrap">{dmy(x.date)}</Td>
                {book !== 'PAPER' && (
                  <Td>
                    <span className={cn('block break-words', x.voided && 'line-through')}>{x.code || '—'}</span>
                    {x.signedOn && <span className="tabular block text-[13px] text-muted">ngày {dmy(x.signedOn)}</span>}
                  </Td>
                )}
                <Td className="min-w-56">
                  <span className={cn('block break-words', x.voided && 'line-through')}>{x.title}</span>
                  {x.note && <span className="block break-words text-[13px] text-muted">{x.note}</span>}
                  {x.voided && <Badge>Đã hủy số</Badge>}
                </Td>
                <Td>{x.party}</Td>
                <Td>{x.handler}</Td>
                {book !== 'PAPER' && (
                  <Td>
                    {x.doneOn ? (
                      <Badge tone="positive">Xong {dmy(x.doneOn)}</Badge>
                    ) : x.dueDate ? (
                      <Badge tone={isLate(x) ? 'critical' : 'warning'}>
                        {isLate(x) ? 'Quá hạn' : 'Hạn'} {dmy(x.dueDate)}
                      </Badge>
                    ) : (
                      <span className="text-muted">Không có hạn</span>
                    )}
                  </Td>
                )}
                <Td>
                  <RowActions>
                    {!x.voided && book !== 'PAPER' && (x.dueDate || x.doneOn) && (
                      <RowButton disabled={desk.isPending} onClick={() => act(x.id, 'PATCH', x.doneOn ? 'open' : 'done')}>
                        {x.doneOn ? 'Chưa xong' : 'Xong'}
                      </RowButton>
                    )}
                    {!x.voided && <RowButton onClick={() => setForm(x)}>Sửa</RowButton>}
                    {x.voided ? <RowButton onClick={() => act(x.id, 'PATCH', 'restore', 'Đã dùng lại số này')}>Dùng lại</RowButton> : <RowButton onClick={() => setAsking({ doc: x, act: 'void' })}>Hủy số</RowButton>}
                    {(x.id === d?.items[0]?.id || x.suffix) && (
                      <RowButton danger onClick={() => setAsking({ doc: x, act: 'delete' })}>
                        Xóa
                      </RowButton>
                    )}
                  </RowActions>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {rows.length > limit && (
        <Button variant="secondary" className="mt-4" onClick={() => setLimit(limit + PAGE)}>
          Xem thêm ({rows.length - limit} dòng)
        </Button>
      )}
      {form && d && <DocForm key={form === 'new' ? `${book}-new` : form.id} book={book} doc={form === 'new' ? null : form} list={d} listYear={year} onClose={() => setForm(null)} onYear={setYear} />}
      <ConfirmDialog
        open={!!asking}
        onClose={() => setAsking(null)}
        loading={desk.isPending}
        tone="danger"
        onConfirm={() => asking && act(asking.doc.id, asking.act === 'void' ? 'PATCH' : 'DELETE', asking.act === 'void' ? 'void' : undefined, asking.act === 'void' ? 'Đã hủy số' : 'Đã xóa')}
        title={asking ? `${asking.act === 'void' ? 'Hủy' : 'Xóa'} số ${no(asking.doc)}?` : ''}
        confirmLabel={asking?.act === 'void' ? 'Hủy số' : 'Xóa'}
        description={asking?.act === 'void' ? 'Dòng này vẫn nằm trong sổ và ghi là đã hủy, số không cấp cho văn bản khác. Bấm Dùng lại nếu đổi ý.' : 'Xóa hẳn khỏi sổ, chỉ dùng khi vừa ghi nhầm. Số này sẽ được cấp cho lần ghi sau.'}
      />
    </div>
  );
}

function Due({ d, onDone, busy }: { d: DocList; onDone: (id: string) => void; busy: boolean }) {
  const [all, setAll] = useState(false);
  const late = d.due.filter((x) => x.dueDate! < d.today).length;
  return (
    <section aria-labelledby="due" className="mt-6">
      <SectionRule id="due" title={`Việc có hạn chưa xong (${d.due.length})`} aside={late ? <span className="font-medium text-critical">{late} việc quá hạn</span> : undefined} />
      <ul className="divide-y divide-ivory-200 rounded-md border border-ivory-300 bg-white">
        {d.due.slice(0, all ? undefined : 5).map((x) => (
          <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
            <Badge tone={x.dueDate! < d.today ? 'critical' : x.dueDate === d.today ? 'warning' : 'neutral'}>{x.dueDate === d.today ? 'Hôm nay' : dmy(x.dueDate!)}</Badge>
            <span className="min-w-0 flex-1 basis-60 break-words">
              {x.title}
              <span className="block text-[13px] text-muted">{[`${x.kind === 'IN' ? 'Đến' : 'Đi'} số ${no(x)} năm ${x.year}`, x.party, x.handler].filter(Boolean).join(', ')}</span>
            </span>
            <RowButton disabled={busy} label={`Xong: ${x.title}`} onClick={() => onDone(x.id)}>
              Xong
            </RowButton>
          </li>
        ))}
      </ul>
      {d.due.length > 5 && (
        <Button variant="link" size="sm" className="mt-2 text-[13px]" onClick={() => setAll(!all)}>
          {all ? 'Thu gọn' : `Xem cả ${d.due.length} việc`}
        </Button>
      )}
    </section>
  );
}

function DocForm({ book, doc, list, listYear, onClose, onYear }: { book: Book; doc: OfficeDoc | null; list: DocList; listYear: number; onClose: () => void; onYear: (y: number) => void }) {
  const b = BOOKS[book];
  const today = todayVN();
  const [f, setF] = useState({
    date: doc?.date ?? (listYear === Number(today.slice(0, 4)) ? today : `${listYear}-12-31`),
    no: doc ? no(doc) : '',
    code: doc?.code ?? '',
    signedOn: doc?.signedOn ?? '',
    party: doc?.party ?? '',
    title: doc?.title ?? '',
    handler: doc?.handler ?? '',
    dueDate: doc?.dueDate ?? '',
    note: doc?.note ?? '',
  });
  const [error, setError] = useState('');
  const teachers = useTeachers();
  const desk = useDesk();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((v) => ({ ...v, [k]: e.target.value }));
  const same = book === 'IN' && f.code.trim() ? list.items.find((x) => x.id !== doc?.id && !x.voided && plain(x.code) === plain(f.code.trim()) && (!f.party.trim() || plain(x.party) === plain(f.party.trim()))) : undefined;
  const parties = [...new Set(list.items.map((x) => x.party).filter(Boolean))].slice(0, 100);
  const sameYear = Number(f.date.slice(0, 4)) === listYear;

  const save = async (more: boolean) => {
    setError('');
    const m = /^(\d{1,5})([a-zđ]{0,2})$/.exec(f.no.trim().toLowerCase());
    if (f.no.trim() && !m) return setError('Số chỉ gồm chữ số, có thể thêm chữ ở cuối như 12a.');
    if (!f.date) return setError(`Nhập ${b.date.toLowerCase()}.`);
    if (f.title.trim().length < 2) return setError(`Nhập ${b.title.toLowerCase()}.`);
    try {
      const r = await desk.mutateAsync({
        path: doc ? `/documents/${doc.id}` : '/documents',
        method: doc ? 'PUT' : 'POST',
        body: { kind: book, date: f.date, ...(m ? { number: Number(m[1]), suffix: m[2] } : {}), code: f.code, signedOn: f.signedOn || null, party: f.party, title: f.title, handler: f.handler, dueDate: f.dueDate || null, note: f.note },
      });
      if (doc) toast.success('Đã lưu');
      else {
        toast.success(`Đã ghi số ${r.number as number}${r.suffix as string}, sổ năm ${r.year as number}`, { duration: 8000 });
        onYear(r.year as number);
      }
      if (more) setF((v) => ({ ...v, no: '', code: '', signedOn: '', title: '', dueDate: '', note: '' }));
      else onClose();
    } catch (e) {
      setError(errText(e, 'Không lưu được'));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!desk.isPending}
      title={doc ? `Sửa số ${no(doc)}` : b.add}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
          {!doc && (
            <Button variant="secondary" onClick={() => save(true)} disabled={desk.isPending}>
              Lưu và ghi tiếp
            </Button>
          )}
          <Button onClick={() => save(false)} loading={desk.isPending}>
            Lưu
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={b.no} hint={doc ? undefined : sameYear ? `Để trống thì lấy số ${list.next}. Chèn số thì ghi như 12a.` : 'Để trống thì lấy số kế tiếp của năm đó.'}>
            {(p) => <Input {...p} value={f.no} maxLength={7} onChange={set('no')} placeholder={doc || !sameYear ? '' : String(list.next)} />}
          </Field>
          <Field label={b.date} required>
            {(p) => <Input {...p} type="date" value={f.date} max={today} onChange={set('date')} />}
          </Field>
          {b.code && (
            <Field label={b.code}>
              {(p) => <Input {...p} value={f.code} maxLength={80} onChange={set('code')} placeholder={book === 'IN' ? 'VD: 125/PGDĐT-THCS' : `VD: ${f.no || list.next}/QĐ-THCS`} />}
            </Field>
          )}
          {book === 'IN' && <Field label="Ngày trên văn bản">{(p) => <Input {...p} type="date" value={f.signedOn} max={f.date} onChange={set('signedOn')} />}</Field>}
        </div>
        {same && (
          <p className="text-[13px] text-warning">
            Văn bản này có thể đã ghi rồi: số đến {no(same)}, ngày {dmy(same.date)}, “{same.title}”.
          </p>
        )}
        <Field label={b.title} required>
          {(p) =>
            book === 'PAPER' ? <Input {...p} list="doc-papers" value={f.title} maxLength={500} onChange={set('title')} placeholder="VD: Giấy xác nhận học sinh để làm thẻ xe buýt" /> : <Textarea {...p} rows={2} value={f.title} maxLength={500} onChange={set('title')} />
          }
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={b.party}>{(p) => <Input {...p} list="doc-parties" value={f.party} maxLength={200} onChange={set('party')} placeholder={book === 'PAPER' ? 'VD: Nguyễn Văn An, 8A1' : ''} />}</Field>
          <Field label={b.handler}>{(p) => <Input {...p} list={book === 'PAPER' ? undefined : 'doc-people'} value={f.handler} maxLength={120} onChange={set('handler')} />}</Field>
          {book !== 'PAPER' && <Field label="Hạn xử lý">{(p) => <Input {...p} type="date" value={f.dueDate} min={f.date} onChange={set('dueDate')} />}</Field>}
          <Field label="Ghi chú">{(p) => <Input {...p} value={f.note} maxLength={500} onChange={set('note')} />}</Field>
        </div>
        <datalist id="doc-papers">
          {PAPERS.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
        <datalist id="doc-parties">
          {book !== 'PAPER' && parties.map((x) => <option key={x} value={x} />)}
        </datalist>
        <datalist id="doc-people">
          {(teachers.data ?? []).map((t) => (
            <option key={t.id} value={t.fullName ?? t.displayName ?? ''} />
          ))}
        </datalist>
        {error && (
          <p role="alert" className="text-sm text-critical">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

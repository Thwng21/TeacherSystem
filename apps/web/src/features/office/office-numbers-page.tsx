'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, Plus, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { PageHeader, SectionRule, Table, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { type RegisterStudent, useOfficeRegister } from './api';
import { MOVE_KINDS, type MoveKind, type StudentMove, useDesk, useMoves } from './desk-api';
import { download, errText, printTable, RangePicker, RANGES, RowActions, RowButton, sheetsToExcel, StudentPicker, Tabs } from './desk-ui';
import { countStudents, maxClassSize } from './numbers';
import { dmy, todayVN } from './office-lib';

export function OfficeNumbersPage() {
  const [tab, setTab] = useState<'size' | 'age' | 'move'>('size');
  return (
    <div>
      <PageHeader eyebrow="Giáo vụ" title="Sĩ số và biến động" description="Số liệu học sinh để làm báo cáo, và sổ theo dõi học sinh chuyển đi, thôi học, chuyển đến." />
      <Tabs
        label="Số liệu"
        value={tab}
        onChange={setTab}
        items={[
          ['size', 'Sĩ số'],
          ['age', 'Độ tuổi'],
          ['move', 'Chuyển đi, chuyển đến'],
        ]}
      />
      <div className="mt-6">{tab === 'move' ? <Moves /> : <Numbers tab={tab} />}</div>
    </div>
  );
}

function Numbers({ tab }: { tab: 'size' | 'age' }) {
  const q = useOfficeRegister();
  const d = useMemo(() => (q.data ? countStudents(q.data.students, q.data.year) : null), [q.data]);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!d || !q.data) return <ListSkeleton rows={8} />;
  if (!d.total.all) return <EmptyState title="Chưa có học sinh nào trong năm học hiện hành" description="Vào Lớp học, tạo lớp rồi nhập danh sách từ Excel." />;
  const sub = `${q.data.year ? `Năm học ${q.data.year}, ` : ''}tính đến ${dmy(todayVN())}`;

  if (tab === 'age') {
    const head = ['Khối', 'Tuổi chuẩn sinh năm', 'Đúng tuổi', 'Lớn hơn tuổi', 'Nhỏ hơn tuổi', 'Chưa có ngày sinh'];
    const rows = d.grades.map((g) => [g.grade, g.birthYear, g.onAge, g.older, g.younger, g.noDob]);
    return (
      <div className="space-y-10">
        <section aria-labelledby="age">
          <SectionRule id="age" title="Độ tuổi theo khối" aside={<Exports title="Thống kê độ tuổi học sinh" sub={sub} head={head} rows={rows} />} />
          <NumTable head={head} rows={rows} />
          {d.unique < d.total.all && <p className="mt-3 text-[13px] text-muted">Em học nhiều lớp cùng khối chỉ tính một lần.</p>}
        </section>
        {d.oddAge.length > 0 && (
          <section aria-labelledby="odd">
            <SectionRule id="odd" title={`Các em khác tuổi chuẩn (${d.oddAge.length})`} />
            <p className="mb-3 text-muted">Lệch nhiều tuổi thường là nhập sai năm sinh. Bấm vào tên để sửa.</p>
            <ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
              {d.oddAge.slice(0, 150).map((s) => (
                <li key={s.id} className="flex items-baseline justify-between gap-2 border-b border-ivory-200 py-2">
                  <Link href={`/office/students/${s.id}`} className="min-w-0 break-words font-medium hover:text-navy-700 hover:underline">
                    {s.fullName}
                  </Link>
                  <span className="tabular shrink-0 text-[13px] text-muted">
                    {s.className}, {dmy(s.dateOfBirth!)}
                  </span>
                </li>
              ))}
            </ul>
            {d.oddAge.length > 150 && <p className="mt-3 text-[13px] text-muted">Đang hiện 150 em đầu.</p>}
          </section>
        )}
      </div>
    );
  }

  const gradeHead = ['Khối', 'Số lớp', 'Học sinh', 'Nam', 'Nữ', 'Chưa ghi giới tính', 'Bình quân mỗi lớp'];
  const gradeRows: (string | number)[][] = [
    ...d.grades.map((g) => [g.grade, g.classes, g.all, g.male, g.female, g.unknown, g.average]),
    ['Toàn trường', d.classes.length, d.unique, d.people.male, d.people.female, d.people.unknown, d.classes.length ? Math.round((d.total.all / d.classes.length) * 10) / 10 : 0],
  ];
  const classHead = ['Lớp', 'Khối', 'Sĩ số', 'Nam', 'Nữ', 'Chưa ghi giới tính'];
  const classRows = d.classes.map((c) => [c.name, c.grade, c.all, c.male, c.female, c.unknown]);
  return (
    <div className="space-y-10">
      <section aria-labelledby="grade">
        <SectionRule id="grade" title="Theo khối" aside={<Exports title="Thống kê sĩ số học sinh" sub={sub} head={gradeHead} rows={gradeRows} extra={{ name: 'Theo lớp', title: `Sĩ số từng lớp. ${sub}`, head: classHead, rows: classRows }} />} />
        <NumTable head={gradeHead} rows={gradeRows} totalRow />
        {d.unique < d.total.all && <p className="mt-3 text-[13px] text-muted">Có {d.total.all - d.unique} lượt em học thêm lớp thứ hai. Dòng từng khối và toàn trường tính mỗi em một lần.</p>}
      </section>
      <section aria-labelledby="class">
        <SectionRule id="class" title="Theo lớp" aside={<Exports title="Sĩ số từng lớp" sub={sub} head={classHead} rows={classRows} />} />
        <NumTable
          head={classHead}
          rows={classRows}
          flag={(i) => {
            const c = d.classes[i];
            return c.all > maxClassSize(c.grade) ? `Vượt ${maxClassSize(c.grade)} em` : null;
          }}
        />
      </section>
    </div>
  );
}

function Exports({ title, sub, head, rows, extra }: { title: string; sub: string; head: string[]; rows: (string | number)[][]; extra?: { name: string; title: string; head: string[]; rows: (string | number)[][] } }) {
  return (
    <span className="flex gap-2">
      <Button variant="secondary" size="sm" onClick={() => void printTable({ title, sub, head, rows, signer: 'Người lập biểu' })}>
        <Printer aria-hidden className="size-4" /> In
      </Button>
      <Button variant="secondary" size="sm" onClick={() => void sheetsToExcel([{ name: 'Tổng hợp', title: `${title}. ${sub}`, head, rows }, ...(extra ? [extra] : [])], title)}>
        <Download aria-hidden className="size-4" /> Excel
      </Button>
    </span>
  );
}

function NumTable({ head, rows, totalRow, flag }: { head: string[]; rows: (string | number)[][]; totalRow?: boolean; flag?: (i: number) => string | null }) {
  return (
    <Table grid>
      <thead>
        <tr>
          {head.map((h, i) => (
            <Th key={h} align={i ? 'right' : 'left'}>
              {h}
            </Th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className={cn(totalRow && i === rows.length - 1 && 'font-semibold')}>
            {r.map((c, k) => (
              <Td key={k} align={k ? 'right' : 'left'} className={cn(k ? 'tabular' : 'font-medium')}>
                {c}
                {k === 0 && flag?.(i) && (
                  <Badge tone="warning" className="ml-2">
                    {flag(i)}
                  </Badge>
                )}
              </Td>
            ))}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function Moves() {
  const [range, setRange] = useState(RANGES.year);
  const [form, setForm] = useState<StudentMove | 'new' | null>(null);
  const [asking, setAsking] = useState<{ m: StudentMove; act: 'return' | 'delete' } | null>(null);
  const q = useMoves(range);
  const desk = useDesk();
  const rows = q.data ?? [];
  const n = (k: MoveKind) => rows.filter((r) => r.kind === k).length;
  const run = async () => {
    const { m, act } = asking!;
    try {
      const r = await desk.mutateAsync(act === 'return' ? { path: `/moves/${m.id}/return`, method: 'POST' } : { path: `/moves/${m.id}`, method: 'DELETE' });
      const classes = (r.classes as string[]) ?? [];
      const left = m.kind !== 'IN' && !m.returnedOn;
      toast.success(classes.length ? `Đã đưa ${m.fullName} về lớp ${classes.join(', ')}` : left ? 'Đã lưu. Lớp cũ không còn, hãy thêm em vào lớp mới ở trang Lớp học.' : 'Đã xóa dòng này', { duration: 7000 });
    } catch (e) {
      toast.error(errText(e, 'Không lưu được'));
    }
    setAsking(null);
  };
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <RangePicker value={range} onChange={setRange} presets={['month', 'year']} />
        <Button variant="secondary" disabled={!rows.length} onClick={() => download(`/office/moves/export?from=${range.from}&to=${range.to}`, 'Chuyển đi, chuyển đến.xlsx')}>
          <Download aria-hidden className="size-4" /> Tải Excel
        </Button>
        <Button onClick={() => setForm('new')}>
          <Plus aria-hidden className="size-4" /> Ghi vào sổ
        </Button>
      </div>
      {q.isPending && <ListSkeleton rows={5} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.data && !rows.length && <EmptyState title="Chưa có em nào chuyển đi hay chuyển đến trong thời gian này" description="Ghi em chuyển trường hoặc thôi học thì em được đưa ra khỏi lớp và khóa tài khoản. Điểm và điểm danh cũ vẫn giữ." />}
      {rows.length > 0 && (
        <div className={cn(q.isPlaceholderData && 'opacity-60')}>
          <p className="mb-3 text-muted">
            {n('OUT')} em chuyển trường, {n('DROP')} em thôi học, {n('IN')} em chuyển đến.
          </p>
          <Table grid>
            <thead>
              <tr>
                <Th>Ngày</Th>
                <Th>Học sinh</Th>
                <Th>Lớp</Th>
                <Th>Loại</Th>
                <Th>Trường</Th>
                <Th>Lý do</Th>
                <Th>Thao tác</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id}>
                  <Td className="tabular whitespace-nowrap">{dmy(m.date)}</Td>
                  <Td>
                    <Link href={`/office/students/${m.studentId}`} className="font-medium hover:text-navy-700 hover:underline">
                      {m.fullName}
                    </Link>
                    <span className="block text-[13px] text-muted">{m.studentCode}</span>
                  </Td>
                  <Td>{m.className}</Td>
                  <Td>
                    <Badge tone={m.kind === 'IN' ? 'positive' : m.kind === 'DROP' ? 'critical' : 'warning'}>{MOVE_KINDS[m.kind]}</Badge>
                    {m.returnedOn && <span className="tabular block text-[13px] text-muted">Quay lại {dmy(m.returnedOn)}</span>}
                  </Td>
                  <Td>{m.place || '—'}</Td>
                  <Td>{m.reason || '—'}</Td>
                  <Td>
                    <RowActions>
                      <RowButton onClick={() => setForm(m)}>Sửa</RowButton>
                      {m.kind !== 'IN' && !m.returnedOn && <RowButton onClick={() => setAsking({ m, act: 'return' })}>Em quay lại</RowButton>}
                      <RowButton danger onClick={() => setAsking({ m, act: 'delete' })}>
                        Xóa
                      </RowButton>
                    </RowActions>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
      {form && <MoveForm move={form === 'new' ? null : form} onClose={() => setForm(null)} />}
      <ConfirmDialog
        open={!!asking}
        onClose={() => setAsking(null)}
        onConfirm={run}
        loading={desk.isPending}
        tone={asking?.act === 'delete' ? 'danger' : 'primary'}
        title={asking?.act === 'return' ? `${asking.m.fullName} đi học lại?` : 'Xóa dòng này khỏi sổ?'}
        confirmLabel={asking?.act === 'return' ? 'Nhận lại' : 'Xóa'}
        description={
          asking?.act === 'return'
            ? 'Em được đưa về lớp cũ và mở lại tài khoản. Dòng trong sổ vẫn giữ, có ghi ngày quay lại.'
            : asking && asking.m.kind !== 'IN' && !asking.m.returnedOn
              ? `Dùng khi ghi nhầm. ${asking.m.fullName} được đưa về lớp cũ và mở lại tài khoản.`
              : 'Chỉ xóa dòng trong sổ, lớp của em không đổi.'
        }
      />
    </div>
  );
}

function MoveForm({ move, onClose }: { move: StudentMove | null; onClose: () => void }) {
  const [student, setStudent] = useState<RegisterStudent | null>(null);
  const [kind, setKind] = useState<MoveKind>(move?.kind ?? 'OUT');
  const [date, setDate] = useState(move?.date ?? todayVN());
  const [place, setPlace] = useState(move?.place ?? '');
  const [reason, setReason] = useState(move?.reason ?? '');
  const [error, setError] = useState('');
  const desk = useDesk();
  const kinds = (Object.keys(MOVE_KINDS) as MoveKind[]).filter((k) => !move || (move.kind === 'IN') === (k === 'IN'));
  const save = async () => {
    setError('');
    const studentId = move?.studentId ?? student?.id;
    if (!studentId) return setError('Chọn học sinh.');
    if (!date) return setError('Nhập ngày.');
    if (kind !== 'DROP' && !place.trim()) return setError(kind === 'OUT' ? 'Nhập trường chuyển đến.' : 'Nhập trường cũ của em.');
    try {
      await desk.mutateAsync({ path: move ? `/moves/${move.id}` : '/moves', method: move ? 'PUT' : 'POST', body: { studentId, kind, date, place, reason } });
      toast.success(move ? 'Đã lưu' : kind === 'IN' ? 'Đã ghi sổ chuyển đến' : 'Đã ghi sổ và đưa em ra khỏi lớp');
      onClose();
    } catch (e) {
      setError(errText(e, 'Không lưu được'));
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!desk.isPending}
      title={move ? `Sửa: ${move.fullName}` : 'Ghi vào sổ'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button variant={!move && kind !== 'IN' ? 'danger' : 'primary'} onClick={save} loading={desk.isPending}>
            {!move && kind !== 'IN' ? 'Ghi sổ và đưa ra khỏi lớp' : 'Lưu'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Loại</legend>
          <div className="flex flex-wrap gap-x-5">
            {kinds.map((k) => (
              <label key={k} className="flex min-h-9 items-center gap-2 text-sm">
                <input type="radio" name="move-kind" checked={kind === k} onChange={() => setKind(k)} className="size-4 accent-navy-900" /> {MOVE_KINDS[k]}
              </label>
            ))}
          </div>
        </fieldset>
        {!move && <StudentPicker value={student} onChange={setStudent} />}
        {!move && kind === 'IN' && <p className="text-[13px] text-muted">Em phải có trong lớp rồi. Nếu chưa, vào Lớp học thêm em trước.</p>}
        <Field label={kind === 'IN' ? 'Ngày vào học' : 'Ngày rời trường'} required>
          {(p) => <Input {...p} type="date" value={date} max={todayVN()} onChange={(e) => setDate(e.target.value)} className="!w-48" />}
        </Field>
        {kind !== 'DROP' && (
          <Field label={kind === 'OUT' ? 'Trường chuyển đến' : 'Trường cũ'} required>
            {(p) => <Input {...p} value={place} maxLength={200} onChange={(e) => setPlace(e.target.value)} placeholder="Tên trường, xã/phường, tỉnh" />}
          </Field>
        )}
        <Field label="Lý do">{(p) => <Input {...p} value={reason} maxLength={255} onChange={(e) => setReason(e.target.value)} placeholder="VD: theo gia đình chuyển nơi ở" />}</Field>
        {!move && kind !== 'IN' && <p className="text-[13px] text-warning">Em sẽ ra khỏi mọi lớp năm nay và không đăng nhập được nữa. Điểm, điểm danh cũ vẫn giữ. Em quay lại thì bấm Em quay lại để vào đúng lớp cũ.</p>}
        {error && (
          <p role="alert" className="text-sm text-critical">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

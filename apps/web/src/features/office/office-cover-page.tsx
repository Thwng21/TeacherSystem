'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Plus, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader, SectionRule, Table, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { type CoverDay, type CoverLesson, LEAVE_KINDS, type LeaveKind, type TeacherLeave, useCoverDay, useCoverSummary, useCoverUpcoming, useDesk } from './desk-api';
import { download, errText, PeriodPicker, periodText, PhoneLink, plain, printTable, RangePicker, RANGES, RowActions, RowButton, spanText, Tabs } from './desk-ui';
import { addDays, dmy, todayVN, WEEKDAYS } from './office-lib';

const weekday = (ymd: string) => WEEKDAYS[(new Date(`${ymd}T00:00:00Z`).getUTCDay() + 6) % 7];
type Tab = 'day' | 'next' | 'sum';

/** Giáo viên nghỉ: tiết nào cần người, ai rảnh để nhờ, cuối tháng ai dạy thay bao nhiêu tiết */
export function OfficeCoverPage() {
  const [tab, setTab] = useState<Tab>('day');
  const [date, setDate] = useState(todayVN);
  const [form, setForm] = useState<TeacherLeave | 'new' | null>(null);
  const day = useCoverDay(date);
  const open = (d: string) => {
    setDate(d);
    setTab('day');
  };

  return (
    <div>
      <PageHeader
        eyebrow="Giáo vụ"
        title="Dạy thay"
        description="Ghi giáo viên nghỉ, trang này lấy các tiết từ thời khóa biểu và gợi ý người đang rảnh. Người được nhờ nhận thông báo ngay."
        actions={
          <Button onClick={() => setForm('new')} disabled={!day.data}>
            <Plus aria-hidden className="size-4" /> Ghi giáo viên nghỉ
          </Button>
        }
      />
      <Tabs
        label="Dạy thay"
        value={tab}
        onChange={setTab}
        items={[
          ['day', 'Trong ngày'],
          ['next', 'Các đợt nghỉ sắp tới'],
          ['sum', 'Tổng hợp tiết dạy thay'],
        ]}
      />
      <div className="mt-6">
        {tab === 'day' && (
          <>
            <div className="mb-6 flex flex-wrap items-center gap-2">
              <Button variant="secondary" aria-label="Ngày trước" onClick={() => setDate(addDays(date, -1))} className="!px-2.5">
                <ChevronLeft aria-hidden className="size-4" />
              </Button>
              <Input type="date" aria-label="Chọn ngày" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="!w-44" />
              <Button variant="secondary" aria-label="Ngày sau" onClick={() => setDate(addDays(date, 1))} className="!px-2.5">
                <ChevronRight aria-hidden className="size-4" />
              </Button>
              <span className="text-muted">{weekday(date)}</span>
              {date !== todayVN() && (
                <Button variant="link" onClick={() => setDate(todayVN())}>
                  Về hôm nay
                </Button>
              )}
            </div>
            {day.isPending && <ListSkeleton rows={6} />}
            {day.isError && <ErrorState error={day.error} onRetry={() => day.refetch()} />}
            {day.data && <DayView d={day.data} stale={day.isPlaceholderData} onEdit={setForm} />}
          </>
        )}
        {tab === 'next' && <Upcoming onOpen={open} onEdit={setForm} />}
        {tab === 'sum' && <Summary />}
      </div>
      {form && day.data && (
        <LeaveDialog
          leave={form === 'new' ? null : form}
          teachers={day.data.teachers}
          date={date}
          onClose={() => setForm(null)}
          onSaved={(from) => {
            setForm(null);
            if (form === 'new') open(from);
          }}
        />
      )}
    </div>
  );
}

function DayView({ d, stale, onEdit }: { d: CoverDay; stale: boolean; onEdit: (l: TeacherLeave) => void }) {
  const [picking, setPicking] = useState<string | null>(null);
  const lesson = d.lessons.find((l) => l.id === picking);
  const need = d.lessons.filter((l) => !l.off && (!l.cover || l.cover.problem));
  const print = () =>
    printTable({
      title: 'Phân công dạy thay',
      sub: `${weekday(d.date)}, ngày ${dmy(d.date)}`,
      head: ['Tiết', 'Giờ', 'Lớp', 'Môn', 'Phòng', 'Giáo viên nghỉ', 'Người dạy thay', 'Dặn dò'],
      rows: d.lessons.map((l) => [l.period, `${l.startTime} – ${l.endTime}`, l.className, l.subject, l.room ?? '', l.teacher, l.off ? 'Nghỉ tiết' : !l.cover ? '' : (l.cover.name ?? 'Lớp tự học'), l.cover?.note ?? '']),
      signer: 'Người lập bảng',
    });

  if (!d.leaves.length) return <EmptyState title="Ngày này không có giáo viên nào nghỉ" description="Khi có giáo viên xin nghỉ, bấm Ghi giáo viên nghỉ. Nghỉ cả ngày, vài tiết hay nhiều ngày liền đều ghi được." />;
  return (
    <div className={cn('space-y-10', stale && 'opacity-60')}>
      <section aria-labelledby="away">
        <SectionRule id="away" title={`Giáo viên nghỉ (${d.leaves.length})`} />
        <LeaveTable leaves={d.leaves} onEdit={onEdit} last={(l) => (l.lessons ? `${l.lessons} tiết` : 'Không có tiết')} lastHead="Tiết trong ngày" />
      </section>
      <section aria-labelledby="need">
        <SectionRule
          id="need"
          title={need.length ? `Còn ${need.length} tiết chưa có người dạy` : 'Các tiết trong ngày'}
          aside={
            d.lessons.length > 0 && (
              <Button variant="secondary" size="sm" onClick={print}>
                <Printer aria-hidden className="size-4" /> In bảng phân công
              </Button>
            )
          }
        />
        {!d.lessons.length ? (
          <p className="text-muted">Thời khóa biểu ngày này không có tiết nào của giáo viên nghỉ. Nếu thực tế có, giáo viên chưa nhập lịch dạy.</p>
        ) : (
          <Table grid>
            <thead>
              <tr>
                <Th align="center">Tiết</Th>
                <Th>Giờ</Th>
                <Th>Lớp</Th>
                <Th>Môn, phòng</Th>
                <Th>Giáo viên nghỉ</Th>
                <Th>Người dạy thay</Th>
                <Th>Thao tác</Th>
              </tr>
            </thead>
            <tbody>
              {d.lessons.map((l) => (
                <tr key={l.id}>
                  <Td align="center" className="tabular font-semibold">
                    {l.period}
                  </Td>
                  <Td className="tabular whitespace-nowrap text-muted">
                    {l.startTime} – {l.endTime}
                  </Td>
                  <Td className="font-medium">{l.className}</Td>
                  <Td>
                    {l.subject}
                    {l.room && <span className="block text-[13px] text-muted">{l.room}</span>}
                  </Td>
                  <Td>{l.teacher}</Td>
                  <Td>
                    {l.off ? (
                      <Badge>Giáo viên đã cho nghỉ tiết</Badge>
                    ) : !l.cover ? (
                      <Badge tone="critical">Chưa xếp</Badge>
                    ) : (
                      <>
                        <span className="block font-medium">{l.cover.name ?? 'Lớp tự học'}</span>
                        {l.cover.phone && <PhoneLink phone={l.cover.phone} name={l.cover.name ?? ''} />}
                        {l.cover.note && <span className="block text-[13px] text-muted">{l.cover.note}</span>}
                        {l.cover.problem && <Badge tone="critical">Xem lại: {l.cover.problem}</Badge>}
                      </>
                    )}
                  </Td>
                  <Td>
                    {!l.off && (
                      <Button variant={l.cover && !l.cover.problem ? 'secondary' : 'primary'} size="sm" onClick={() => setPicking(l.id)}>
                        {l.cover ? 'Đổi' : 'Xếp người'}
                      </Button>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>
      {lesson && <AssignDialog key={lesson.id} l={lesson} date={d.date} past={d.date < d.today} onClose={() => setPicking(null)} />}
    </div>
  );
}

function LeaveTable<T extends TeacherLeave>({ leaves, onEdit, last, lastHead }: { leaves: T[]; onEdit: (l: TeacherLeave) => void; last: (l: T) => React.ReactNode; lastHead: string }) {
  const [removing, setRemoving] = useState<T | null>(null);
  const desk = useDesk();
  const remove = async () => {
    try {
      const r = await desk.mutateAsync({ path: `/cover/leaves/${removing!.id}`, method: 'DELETE' });
      toast.success(r.released ? `Đã xóa, bỏ ${r.released as number} tiết dạy thay` : 'Đã xóa đợt nghỉ');
    } catch (e) {
      toast.error(errText(e, 'Không xóa được'));
    }
    setRemoving(null);
  };
  return (
    <>
      <Table grid>
        <thead>
          <tr>
            <Th>Giáo viên</Th>
            <Th>Thời gian</Th>
            <Th>Lý do</Th>
            <Th>{lastHead}</Th>
            <Th>Thao tác</Th>
          </tr>
        </thead>
        <tbody>
          {leaves.map((l) => (
            <tr key={l.id}>
              <Td>
                <span className="block font-medium">{l.teacher}</span>
                {l.phone && <PhoneLink phone={l.phone} name={l.teacher} />}
              </Td>
              <Td>
                <span className="tabular block">{spanText(l.fromDate, l.toDate)}</span>
                <span className="text-[13px] text-muted">{periodText(l.periods)}</span>
              </Td>
              <Td>
                {LEAVE_KINDS[l.kind] ?? l.kind}
                {l.reason && <span className="block text-[13px] text-muted">{l.reason}</span>}
              </Td>
              <Td>{last(l)}</Td>
              <Td>
                <RowActions>
                  <RowButton onClick={() => onEdit(l)}>Sửa</RowButton>
                  <RowButton danger onClick={() => setRemoving(l)}>
                    Xóa
                  </RowButton>
                </RowActions>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={remove}
        loading={desk.isPending}
        tone="danger"
        title="Xóa đợt nghỉ?"
        confirmLabel="Xóa"
        description={removing && `Xóa đợt nghỉ ${spanText(removing.fromDate, removing.toDate)} của ${removing.teacher}. Các tiết đã xếp người dạy thay cũng bị bỏ, người dạy thay được báo lại. Nếu giáo viên chỉ đi làm sớm hơn, hãy bấm Sửa và rút ngắn ngày.`}
      />
    </>
  );
}

function LeaveDialog({ leave, teachers, date, onClose, onSaved }: { leave: TeacherLeave | null; teachers: CoverDay['teachers']; date: string; onClose: () => void; onSaved: (from: string) => void }) {
  const [teacherId, setTeacherId] = useState(leave?.teacherId ?? '');
  const [kind, setKind] = useState<LeaveKind>(leave?.kind ?? 'PERSONAL');
  const [from, setFrom] = useState(leave?.fromDate ?? date);
  const [to, setTo] = useState(leave?.toDate ?? date);
  const [periods, setPeriods] = useState<number[]>(leave?.periods ?? []);
  const [reason, setReason] = useState(leave?.reason ?? '');
  const [error, setError] = useState('');
  const desk = useDesk();
  const save = async () => {
    setError('');
    if (!teacherId) return setError('Chọn giáo viên nghỉ.');
    if (!from || !to || to < from) return setError('Ngày kết thúc phải từ ngày bắt đầu trở đi.');
    try {
      const r = await desk.mutateAsync({ path: leave ? `/cover/leaves/${leave.id}` : '/cover/leaves', method: leave ? 'PUT' : 'POST', body: { teacherId, kind, fromDate: from, toDate: to, periods, reason } });
      toast.success(r.released ? `Đã lưu, bỏ ${r.released as number} tiết không cần dạy thay nữa` : 'Đã lưu');
      onSaved(from);
    } catch (e) {
      setError(errText(e, 'Không lưu được'));
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!desk.isPending}
      title={leave ? 'Sửa đợt nghỉ' : 'Ghi giáo viên nghỉ'}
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
        <Field label="Giáo viên" required>
          {(p) => (
            <Select {...p} value={teacherId} disabled={!!leave} onChange={(e) => setTeacherId(e.target.value)}>
              <option value="">Chọn giáo viên</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Lý do" required>
          {(p) => (
            <Select {...p} value={kind} onChange={(e) => setKind(e.target.value as LeaveKind)}>
              {Object.entries(LEAVE_KINDS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Từ ngày" required>
            {(p) => (
              <Input
                {...p}
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  if (to < e.target.value) setTo(e.target.value);
                }}
              />
            )}
          </Field>
          <Field label="Đến hết ngày" required>
            {(p) => <Input {...p} type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />}
          </Field>
        </div>
        <PeriodPicker value={periods} onChange={setPeriods} />
        <Field label="Ghi chú">{(p) => <Input {...p} value={reason} maxLength={255} onChange={(e) => setReason(e.target.value)} placeholder="VD: có đơn, đã báo hiệu trưởng" />}</Field>
        {error && (
          <p role="alert" className="text-sm text-critical">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

const SELF = 'self';

function AssignDialog({ l, date, past, onClose }: { l: CoverLesson; date: string; past: boolean; onClose: () => void }) {
  const [pick, setPick] = useState<string>(l.cover ? (l.cover.substituteId ?? SELF) : '');
  const [note, setNote] = useState(l.cover?.note ?? '');
  const [term, setTerm] = useState('');
  const [error, setError] = useState('');
  const desk = useDesk();
  const words = plain(term).split(/\s+/).filter(Boolean);
  const shown = l.candidates.filter((c) => words.every((w) => plain(c.name).includes(w)));
  const chosen = l.candidates.find((c) => c.id === pick);
  const run = async (method: 'PUT' | 'DELETE') => {
    setError('');
    try {
      await desk.mutateAsync({ path: `/cover/lessons/${l.id}`, method, body: method === 'PUT' ? { substituteId: pick === SELF ? null : pick, note, force: !!chosen?.busy } : undefined });
      toast.success(method === 'DELETE' ? 'Đã bỏ phân công' : pick === SELF || past ? 'Đã lưu' : `Đã xếp và báo cho ${chosen?.name}`);
      onClose();
    } catch (e) {
      setError(errText(e, 'Không lưu được'));
    }
  };
  const row = (id: string, main: React.ReactNode, sub: React.ReactNode, muted = false) => (
    <li key={id}>
      <label className={cn('flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2', pick === id ? 'bg-navy-100' : 'hover:bg-ivory-100', muted && 'text-muted')}>
        <input type="radio" name="cover" checked={pick === id} onChange={() => setPick(id)} className="size-4 shrink-0 accent-navy-900" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{main}</span>
          <span className="block text-[13px] text-muted">{sub}</span>
        </span>
      </label>
    </li>
  );
  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!desk.isPending}
      title={`Tiết ${l.period}, lớp ${l.className}`}
      description={`${weekday(date)} ${dmy(date)}, ${l.startTime} – ${l.endTime}. ${l.subject}, thay ${l.teacher}.`}
      footer={
        <>
          {l.cover && (
            <Button variant="ghost" className="mr-auto !text-critical" disabled={desk.isPending} onClick={() => run('DELETE')}>
              Bỏ phân công
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={() => run('PUT')} disabled={!pick || (pick !== SELF && !chosen)} loading={desk.isPending}>
            {chosen?.busy ? 'Vẫn xếp người này' : 'Lưu'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {l.candidates.length > 8 && <Input aria-label="Tìm giáo viên" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Tìm tên giáo viên" />}
        <ul className="max-h-80 divide-y divide-ivory-200 overflow-y-auto rounded-xs border border-ivory-300 bg-white">
          {!words.length && row(SELF, 'Lớp tự học', 'Không cử ai dạy thay. Ghi ai trông lớp ở phần dặn dò.')}
          {shown.map((c) =>
            row(
              c.id,
              c.name,
              [c.busy ? `Bận: ${c.busy}` : c.planned ? 'Rảnh' : 'Chưa nhập lịch dạy, hỏi lại trước khi xếp', c.sameSubject && 'cùng môn', c.knowsClass && 'có dạy lớp này', c.covered ? `tháng này đã dạy thay ${c.covered} tiết` : ''].filter(Boolean).join(', '),
              !!c.busy,
            ),
          )}
          {!shown.length && <li className="px-3 py-3 text-[13px] text-muted">Không có giáo viên nào khớp.</li>}
        </ul>
        {chosen?.busy && <p className="text-[13px] text-warning">{chosen.name} {chosen.busy} cùng giờ này. Chỉ xếp khi gộp lớp hoặc trông hai lớp.</p>}
        <Field label="Dặn dò">{(p) => <Input {...p} value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} placeholder="VD: cho lớp làm bài tập trang 45" />}</Field>
        {error && (
          <p role="alert" className="text-sm text-critical">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

function Upcoming({ onOpen, onEdit }: { onOpen: (d: string) => void; onEdit: (l: TeacherLeave) => void }) {
  const q = useCoverUpcoming();
  if (q.isPending) return <ListSkeleton rows={5} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data.length) return <EmptyState title="Chưa có đợt nghỉ nào từ hôm nay trở đi" description="Giáo viên báo trước ngày nghỉ thì ghi ngay để xếp người sớm." />;
  return (
    <LeaveTable
      leaves={q.data}
      onEdit={onEdit}
      lastHead="Tiết còn phải xếp"
      last={(l) =>
        !l.lessons ? (
          <span className="text-muted">Chưa có tiết nào trong lịch</span>
        ) : !l.open ? (
          <Badge tone="positive">Đã xếp đủ {l.lessons} tiết</Badge>
        ) : (
          <>
            <Badge tone="critical">
              Còn {l.open}/{l.lessons} tiết
            </Badge>
            <span className="mt-1 flex flex-wrap gap-x-3">
              {l.openDays.map((d) => (
                <RowButton key={d} label={`Xếp người ngày ${dmy(d)}`} onClick={() => onOpen(d)}>
                  {d.slice(8)}/{d.slice(5, 7)}
                </RowButton>
              ))}
            </span>
          </>
        )
      }
    />
  );
}

function Summary() {
  const [range, setRange] = useState(RANGES.month);
  const q = useCoverSummary(range);
  const d = q.data;
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <RangePicker value={range} onChange={setRange} presets={['month', 'lastMonth', 'year']} />
        <Button variant="secondary" disabled={!d?.detail.length} onClick={() => download(`/office/cover/summary/export?from=${range.from}&to=${range.to}`, `Dạy thay ${range.from} ${range.to}.xlsx`)}>
          <Download aria-hidden className="size-4" /> Tải Excel
        </Button>
      </div>
      {q.isPending && <ListSkeleton rows={5} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {d && !d.detail.length && <EmptyState title="Không có tiết nào phải dạy thay trong thời gian này" />}
      {d && d.detail.length > 0 && (
        <div className={cn('space-y-10', q.isPlaceholderData && 'opacity-60')}>
          <section aria-labelledby="by-teacher">
            <SectionRule id="by-teacher" title="Theo giáo viên" />
            <p className="mb-3 text-muted">
              {d.detail.length} tiết có giáo viên nghỉ: {d.detail.length - d.open - d.self} tiết có người dạy thay, {d.self} tiết tự học, {d.open} tiết chưa xếp.
            </p>
            <Table grid>
              <thead>
                <tr>
                  <Th>Giáo viên</Th>
                  <Th align="right">Tiết dạy thay</Th>
                  <Th align="right">Tiết nghỉ</Th>
                  <Th align="right">Số ngày có tiết nghỉ</Th>
                </tr>
              </thead>
              <tbody>
                {d.teachers.map((t) => (
                  <tr key={t.teacherId}>
                    <Td className="font-medium">{t.name}</Td>
                    <Td align="right" className="tabular font-semibold">
                      {t.taught}
                    </Td>
                    <Td align="right" className="tabular">
                      {t.missed}
                    </Td>
                    <Td align="right" className="tabular">
                      {t.days}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </section>
          <section aria-labelledby="by-lesson">
            <SectionRule id="by-lesson" title="Từng tiết" />
            <Table grid>
              <thead>
                <tr>
                  <Th>Ngày</Th>
                  <Th align="center">Tiết</Th>
                  <Th>Lớp</Th>
                  <Th>Môn</Th>
                  <Th>Giáo viên nghỉ</Th>
                  <Th>Người dạy thay</Th>
                </tr>
              </thead>
              <tbody>
                {d.detail.slice(0, 300).map((x, i) => (
                  <tr key={i}>
                    <Td className="tabular whitespace-nowrap">{dmy(x.date)}</Td>
                    <Td align="center" className="tabular">
                      {x.period}
                    </Td>
                    <Td>{x.className}</Td>
                    <Td>{x.subject}</Td>
                    <Td>{x.teacher}</Td>
                    <Td className={cn(x.cover === 'Chưa xếp' && 'text-critical')}>{x.cover}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            {d.detail.length > 300 && <p className="mt-3 text-[13px] text-muted">Đang hiện 300 tiết đầu. File Excel có đủ {d.detail.length} tiết.</p>}
          </section>
        </div>
      )}
    </div>
  );
}

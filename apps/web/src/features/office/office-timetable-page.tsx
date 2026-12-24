'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader, SectionRule, Table, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { type OfficeWeek, useOfficeWeek } from './api';
import { addDays, dmy, mondayOf, todayVN, WEEKDAYS } from './office-lib';

type Entry = OfficeWeek['entries'][number];

export function OfficeTimetablePage() {
  const [week, setWeek] = useState(() => mondayOf(todayVN()));
  const [by, setBy] = useState<'class' | 'teacher'>('class');
  const [picked, setPicked] = useState('');
  const q = useOfficeWeek(week);
  const d = q.data;

  const names = useMemo(() => ({ c: new Map(d?.classes.map((c) => [c.id, c.name])), t: new Map(d?.teachers.map((t) => [t.id, t.name])) }), [d]);
  const className = (e: Entry) => names.c.get(e.classId) ?? 'Lớp năm trước';
  const teacherName = (e: Entry) => names.t.get(e.teacherId) ?? 'Giáo viên đã nghỉ';
  const options = (by === 'class' ? d?.classes : d?.teachers) ?? [];
  const current = options.some((o) => o.id === picked) ? picked : (options[0]?.id ?? '');

  return (
    <div>
      <PageHeader
        eyebrow="Giáo vụ"
        title="Thời khóa biểu toàn trường"
        description="Ghép từ lịch dạy giáo viên đã nhập. Giáo viên tự sửa lịch của mình, trang này chỉ xem."
        actions={
          <span className="flex items-center gap-1">
            <Button variant="secondary" aria-label="Tuần trước" onClick={() => setWeek(addDays(week, -7))} className="!px-2.5">
              <ChevronLeft aria-hidden className="size-4" />
            </Button>
            <span className="tabular min-w-44 text-center text-sm font-medium">
              {dmy(week)} – {dmy(addDays(week, 6))}
            </span>
            <Button variant="secondary" aria-label="Tuần sau" onClick={() => setWeek(addDays(week, 7))} className="!px-2.5">
              <ChevronRight aria-hidden className="size-4" />
            </Button>
          </span>
        }
      />
      <div className="mt-6">
        {q.isPending && <ListSkeleton rows={8} />}
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {d && (
          <div className={cn('space-y-10', q.isPlaceholderData && 'opacity-60')}>
            <section aria-label="Lịch trong tuần">
              <div className="mb-4 flex flex-wrap gap-2">
                <Select aria-label="Xem theo" value={by} onChange={(e) => setBy(e.target.value as typeof by)} className="!w-44">
                  <option value="class">Xem theo lớp</option>
                  <option value="teacher">Xem theo giáo viên</option>
                </Select>
                <Select aria-label={by === 'class' ? 'Lớp' : 'Giáo viên'} value={current} onChange={(e) => setPicked(e.target.value)} className="!w-56">
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </Select>
              </div>
              <Grid
                week={d.from}
                entries={d.entries.filter((e) => (by === 'class' ? e.classId : e.teacherId) === current)}
                clash={new Set(d.clashes.flatMap((c) => [c.a, c.b]))}
                top={(e) => (by === 'class' ? e.subject : className(e))}
                sub={(e) => (by === 'class' ? teacherName(e) : e.subject)}
              />
            </section>
            <Clashes d={d} className={className} teacherName={teacherName} />
            <FreeTeachers key={d.from} d={d} />
          </div>
        )}
      </div>
    </div>
  );
}

function Grid({ week, entries, clash, top, sub }: { week: string; entries: Entry[]; clash: Set<string>; top: (e: Entry) => string; sub: (e: Entry) => string }) {
  if (!entries.length) return <EmptyState title="Chưa có tiết nào trong tuần này" description="Giáo viên chưa nhập thời khóa biểu cho tuần đang xem." />;
  const sunday = entries.some((e) => e.date === addDays(week, 6));
  const days = WEEKDAYS.slice(0, sunday ? 7 : 6).map((label, i) => ({ label, date: addDays(week, i) }));
  const periods = [...new Set(entries.map((e) => e.period))].sort((a, b) => a - b);
  return (
    <Table grid>
      <thead>
        <tr>
          <Th align="center" className="w-14">
            Tiết
          </Th>
          {days.map((d) => (
            <Th key={d.date}>
              {d.label} <span className="tabular font-normal">{d.date.slice(8)}/{d.date.slice(5, 7)}</span>
            </Th>
          ))}
        </tr>
      </thead>
      <tbody>
        {periods.map((p) => (
          <tr key={p}>
            <Td align="center" className="tabular font-semibold">
              {p}
            </Td>
            {days.map((d) => (
              <Td key={d.date} className="!align-top">
                {entries
                  .filter((e) => e.date === d.date && e.period === p)
                  .map((e) => (
                    <div key={e.id} className="mb-1 last:mb-0">
                      <span className={cn('block font-medium', e.off && 'text-subtle line-through')}>{top(e)}</span>
                      <span className="block text-[13px] text-muted">{sub(e)}</span>
                      <span className="tabular block text-[12px] text-subtle">
                        {e.startTime} – {e.endTime}
                        {e.room && ` · ${e.room}`}
                      </span>
                      {e.off && <span className="text-[12px] text-warning">Nghỉ tiết</span>}
                      {clash.has(e.id) && <span className="block text-[12px] font-semibold text-critical">Bị trùng</span>}
                    </div>
                  ))}
              </Td>
            ))}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function Clashes({ d, className, teacherName }: { d: OfficeWeek; className: (e: Entry) => string; teacherName: (e: Entry) => string }) {
  const byId = new Map(d.entries.map((e) => [e.id, e]));
  return (
    <section aria-labelledby="clash">
      <SectionRule id="clash" title={`Tiết bị trùng (${d.clashes.length})`} />
      {d.clashes.length === 0 ? (
        <p className="text-muted">Tuần này không có lớp hay phòng nào bị trùng giờ.</p>
      ) : (
        <Table grid>
          <thead>
            <tr>
              <Th>Ngày</Th>
              <Th>Trùng</Th>
              <Th>Tiết thứ nhất</Th>
              <Th>Tiết thứ hai</Th>
            </tr>
          </thead>
          <tbody>
            {d.clashes.map((c) => {
              const [a, b] = [byId.get(c.a), byId.get(c.b)];
              if (!a || !b) return null;
              const show = (e: Entry) => `${className(e)}, ${e.subject}, ${teacherName(e)} (${e.startTime} – ${e.endTime})`;
              return (
                <tr key={`${c.a}-${c.b}`}>
                  <Td className="tabular whitespace-nowrap">{dmy(a.date)}</Td>
                  <Td className="font-medium text-critical">{c.kind === 'ROOM' ? `Phòng ${a.room}` : `Lớp ${className(a)}`}</Td>
                  <Td>{show(a)}</Td>
                  <Td>{show(b)}</Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </section>
  );
}

/** Cần người dạy thay: ai không có tiết trong khoảng giờ đó */
function FreeTeachers({ d }: { d: OfficeWeek }) {
  const today = todayVN();
  const [date, setDate] = useState(today >= d.from && today <= addDays(d.from, 6) ? today : d.from);
  const [from, setFrom] = useState('07:00');
  const [to, setTo] = useState('07:45');
  const inWeek = date >= d.from && date <= addDays(d.from, 6);
  const ok = inWeek && from < to;
  const busy = new Set(d.entries.filter((e) => !e.off && e.date === date && e.startTime < to && from < e.endTime).map((e) => e.teacherId));
  const planned = new Set(d.entries.map((e) => e.teacherId));
  const free = d.teachers.filter((t) => !busy.has(t.id));
  const known = free.filter((t) => planned.has(t.id));
  const unknown = free.filter((t) => !planned.has(t.id));
  return (
    <section aria-labelledby="free">
      <SectionRule id="free" title="Tìm giáo viên đang rảnh" />
      <div className="flex flex-wrap gap-3">
        <Field label="Ngày">{(p) => <Input {...p} type="date" value={date} min={d.from} max={addDays(d.from, 6)} onChange={(e) => setDate(e.target.value)} />}</Field>
        <Field label="Từ">{(p) => <Input {...p} type="time" value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
        <Field label="Đến">{(p) => <Input {...p} type="time" value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
      </div>
      {!ok ? (
        <p className="mt-4 text-critical">{inWeek ? 'Giờ kết thúc phải sau giờ bắt đầu.' : 'Chọn một ngày trong tuần đang xem.'}</p>
      ) : (
        <>
          {known.length ? (
            <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {known.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2 rounded-md border border-ivory-300 bg-white px-3 py-2">
                  <span className="font-medium">{t.name}</span>
                  {t.phone && (
                    <a href={`tel:${t.phone.replace(/[^\d+]/g, '')}`} className="tabular inline-flex items-center gap-1 whitespace-nowrap text-[13px] text-navy-700 hover:underline">
                      <Phone aria-hidden className="size-3.5" /> {t.phone}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-muted">Không có giáo viên nào rảnh trong giờ này.</p>
          )}
          {unknown.length > 0 && <p className="mt-3 text-[13px] text-muted">Chưa rõ vì tuần này chưa nhập lịch: {unknown.map((t) => t.name).join(', ')}.</p>}
        </>
      )}
    </section>
  );
}

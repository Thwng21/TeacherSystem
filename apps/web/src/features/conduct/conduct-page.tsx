'use client';

import Link from 'next/link';
import { useMemo, useState, type FormEvent } from 'react';
import { ArrowDownAZ, Check, ChevronLeft, ChevronRight, Download, History, Plus, Send, Sparkles, Undo2, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { CONDUCT_MAX_POINTS, CONDUCT_PRESETS, sameReason } from '@teacheros/shared';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { PageHeader, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { errMsg } from '@/features/assignments/shared-ui';
import { ClassGate, ClassSelect, useClassParam } from '@/features/class-tools/class-picker';
import { addDays, dayMonth, dmy, dowShort, startOfWeek, todayYmd } from '@/features/schedule/week-utils';
import { useReasons } from '@/features/settings/api';
import { downloadFile } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useAddConduct, useConduct, useConductWeek, useSendWeek, useStudentConduct, useUndoConduct, type AddConductInput, type ConductOverview, type ConductStudent } from './api';
import { BadgeGrid, BadgeIcon, pointTone, RecordList, signed, WeekBars } from './conduct-parts';

type Tab = 'give' | 'week' | 'history';
type Sort = 'number' | 'total' | 'low';

/** Ghi điểm và hiện nút Hoàn tác ngay trên thông báo. */
export function useGivePoints(classId: string) {
  const add = useAddConduct(classId);
  const undo = useUndoConduct();
  const give = async (v: AddConductInput, who: string) => {
    try {
      const r = await add.mutateAsync(v);
      toast.success(`${signed(v.points)} ${v.reason}: ${who}`, {
        duration: 8000,
        action: {
          label: 'Hoàn tác',
          onClick: () => undo.mutate(r.batchId, { onSuccess: () => toast.info('Đã hoàn tác'), onError: (e) => toast.error(errMsg(e, 'Không hoàn tác được')) }),
        },
      });
      return true;
    } catch (e) {
      toast.error(errMsg(e, 'Không ghi được điểm'));
      return false;
    }
  };
  return { give, pending: add.isPending };
}

function ReasonChip({ reason, points, onClick, disabled }: { reason: string; points: number; onClick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-9 items-center gap-2 rounded-full border px-3 py-1 text-left text-[13.5px] transition-colors disabled:opacity-50',
        points > 0 ? 'border-leaf-600/30 bg-leaf-100 text-navy-900 enabled:hover:border-leaf-600' : 'border-coral-600/30 bg-coral-100 text-navy-900 enabled:hover:border-coral-600',
      )}
    >
      <b className={cn('tabular', pointTone(points))}>{signed(points)}</b> {reason}
    </button>
  );
}

function CustomReason({ onGive, disabled }: { onGive: (v: Omit<AddConductInput, 'studentIds'>) => Promise<boolean>; disabled: boolean }) {
  const today = todayYmd();
  const [v, setV] = useState({ sign: '1', points: '1', reason: '', note: '', date: today });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = Math.min(CONDUCT_MAX_POINTS, Math.max(1, Math.round(Number(v.points) || 1))) * Number(v.sign);
    if (await onGive({ points: n, reason: v.reason.trim(), note: v.note.trim() || undefined, date: v.date })) setV({ ...v, reason: '', note: '' });
  };
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-sm border border-ivory-300 bg-white p-3 sm:grid-cols-[auto_1fr_auto]">
      <div className="flex gap-2">
        <Field label="Loại">
          {(p) => (
            <Select {...p} className="!w-24" value={v.sign} onChange={(e) => setV({ ...v, sign: e.target.value })}>
              <option value="1">Cộng</option>
              <option value="-1">Trừ</option>
            </Select>
          )}
        </Field>
        <Field label="Điểm">{(p) => <Input {...p} type="number" min={1} max={CONDUCT_MAX_POINTS} className="!w-20" value={v.points} onChange={(e) => setV({ ...v, points: e.target.value })} />}</Field>
      </div>
      <Field label="Lý do" required>
        {(p) => <Input {...p} value={v.reason} maxLength={120} placeholder="Ví dụ: Trực nhật tốt" onChange={(e) => setV({ ...v, reason: e.target.value })} />}
      </Field>
      <Field label="Ngày">{(p) => <Input {...p} type="date" max={today} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value || today })} />}</Field>
      <Field label="Ghi chú" className="sm:col-span-2">
        {(p) => <Input {...p} value={v.note} maxLength={500} placeholder="Học sinh và phụ huynh đọc được" onChange={(e) => setV({ ...v, note: e.target.value })} />}
      </Field>
      <Button type="submit" className="self-end" disabled={disabled || !v.reason.trim()}>
        <Plus aria-hidden className="size-4" /> Ghi điểm
      </Button>
    </form>
  );
}

function StudentBookDialog({ student, onClose }: { student: { id: string; fullName: string } | null; onClose: () => void }) {
  const q = useStudentConduct(student?.id ?? null);
  const d = q.data;
  return (
    <Dialog open={!!student} onClose={onClose} size="lg" title={student?.fullName ?? ''} description="Sổ điểm nề nếp">
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={4} />}
      {d && student && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <p className={cn('tabular font-serif text-[32px] font-semibold leading-9', pointTone(d.total))}>{signed(d.total)} điểm</p>
            <p className="text-[13.5px] text-muted">
              Cộng {d.plus} ({d.plusCount} lần), trừ {d.minus} ({d.minusCount} lần)
            </p>
            <Link href={`/teacher/students/${student.id}`} className={buttonClass('secondary', 'sm', 'sm:ml-auto')}>
              <UserRound aria-hidden className="size-3.5" /> Hồ sơ học sinh
            </Link>
          </div>
          <WeekBars weeks={d.weeks} />
          <BadgeGrid badges={d.badges} />
          <RecordList records={d.records} showClass />
        </div>
      )}
    </Dialog>
  );
}

function GiveTab({ d, classId }: { d: ConductOverview; classId: string }) {
  const { give, pending } = useGivePoints(classId);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState<Sort>('number');
  const [book, setBook] = useState<ConductStudent | null>(null);
  const [custom, setCustom] = useState(false);
  const students = useMemo(() => {
    const list = [...d.students];
    if (sort !== 'number') list.sort((a, b) => (sort === 'total' ? b.total - a.total : a.total - b.total) || (a.number ?? 0) - (b.number ?? 0));
    return list;
  }, [d.students, sort]);
  const chosen = d.students.filter((s) => picked.has(s.id));
  const all = chosen.length === d.students.length;
  const reasons = useReasons();
  // Lý do ghi tay gần đây, chưa có trong danh sách ở Cài đặt
  const mine = d.reasons.filter((r) => ![...reasons, ...CONDUCT_PRESETS].some((p) => sameReason(p.reason, r.reason))).slice(0, 8);

  const run = async (v: Omit<AddConductInput, 'studentIds'>) => {
    const who = all ? 'cả lớp' : chosen.length > 2 ? `${chosen.length} em` : chosen.map((s) => s.fullName).join(', ');
    const ok = await give({ ...v, studentIds: chosen.map((s) => s.id) }, who);
    if (ok) setPicked(new Set());
    return ok;
  };
  const top = [...d.students].filter((s) => s.total > 0).sort((a, b) => b.total - a.total).slice(0, 5);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setPicked(all ? new Set() : new Set(d.students.map((s) => s.id)))}>
            <Check aria-hidden className="size-3.5" /> {all ? 'Bỏ chọn tất cả' : 'Chọn cả lớp'}
          </Button>
          {chosen.length > 0 && !all && (
            <Button variant="ghost" size="sm" onClick={() => setPicked(new Set())}>
              Bỏ chọn {chosen.length} em
            </Button>
          )}
          <label className="ml-auto flex items-center gap-2 text-[13px] text-muted">
            <ArrowDownAZ aria-hidden className="size-4" />
            <span className="sr-only">Sắp xếp</span>
            <Select className="h-8 !w-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="number">Theo số thứ tự</option>
              <option value="total">Điểm cao trước</option>
              <option value="low">Điểm thấp trước</option>
            </Select>
          </label>
        </div>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {students.map((s) => {
            const on = picked.has(s.id);
            return (
              <li key={s.id} className={cn('relative flex flex-col rounded-sm border bg-white transition-colors', on ? 'border-navy-700 bg-navy-100 ring-2 ring-navy-700' : 'border-ivory-300 hover:border-navy-300')}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setPicked((x) => {
                      const n = new Set(x);
                      if (!n.delete(s.id)) n.add(s.id);
                      return n;
                    })
                  }
                  className="flex flex-1 flex-col p-3 text-left"
                >
                  <span className="flex w-full items-start justify-between gap-2">
                    <span className="tabular text-[12px] text-subtle">{s.number ?? ''}</span>
                    <span className={cn('tabular font-serif text-[22px] font-semibold leading-6', pointTone(s.total))}>{s.total ? signed(s.total) : 0}</span>
                  </span>
                  <span className="mt-1 line-clamp-2 text-[14px] font-medium leading-5 text-ink">{s.fullName}</span>
                  <span className="mt-auto pt-1.5 text-[12px] text-muted">{s.today ? `Hôm nay ${signed(s.today)}` : s.week ? `Tuần này ${signed(s.week)}` : ' '}</span>
                </button>
                <button type="button" onClick={() => setBook(s)} className="flex h-9 items-center gap-1 border-t border-ivory-200 px-3 text-[12.5px] font-medium text-navy-700 hover:bg-ivory-100" aria-label={`Xem sổ điểm của ${s.fullName}`}>
                  {s.badges.slice(-4).map((b) => (
                    <BadgeIcon key={b} badge={b} />
                  ))}
                  <span className="ml-auto">Chi tiết</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <aside className="space-y-4">
        <section className="rounded-sm border border-ivory-300 bg-white p-4">
          <h2 className="font-serif text-[18px] font-semibold text-navy-900">Dẫn đầu lớp</h2>
          {top.length ? (
            <ol className="mt-2 divide-y divide-ivory-200">
              {top.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-2">
                  <span className={cn('grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold', s.rank === 1 ? 'bg-sun-500 text-navy-950' : 'bg-ivory-200 text-muted')}>{s.rank}</span>
                  <span className="min-w-0 flex-1 truncate text-[13.5px]">{s.fullName}</span>
                  <b className="tabular text-leaf-600">{signed(s.total)}</b>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 text-[13.5px] text-muted">Chọn học sinh rồi chọn lý do để ghi điểm đầu tiên.</p>
          )}
        </section>
      </aside>

      {chosen.length > 0 && (
        <div role="region" aria-label="Chọn lý do" className="sticky bottom-0 z-10 -mx-4 max-h-[48dvh] overflow-y-auto border-t border-ivory-300 bg-ivory-50/95 px-4 py-3 shadow-paper backdrop-blur md:mx-0 md:rounded-sm md:border xl:col-span-2">
          <p className="mb-2 text-[13.5px]">
            <b>{all ? 'Cả lớp' : `${chosen.length} em`}</b>
            {chosen.length <= 3 && <span className="text-muted">: {chosen.map((s) => s.fullName).join(', ')}</span>}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {[...reasons.filter((p) => p.points > 0), ...mine.filter((p) => p.points > 0), ...reasons.filter((p) => p.points < 0), ...mine.filter((p) => p.points < 0)].map((p) => (
              <ReasonChip key={p.reason} reason={p.reason} points={p.points} disabled={pending} onClick={() => run({ points: p.points, reason: p.reason })} />
            ))}
            <Button variant="secondary" size="sm" className="h-9 rounded-full" aria-expanded={custom} onClick={() => setCustom(!custom)}>
              <Plus aria-hidden className="size-3.5" /> Lý do khác
            </Button>
            <Link href="/teacher/settings?muc=day-hoc" className={buttonClass('ghost', 'sm', 'h-9')}>
              Sửa danh sách
            </Link>
          </div>
          {custom && (
            <div className="mt-3">
              <CustomReason onGive={run} disabled={pending} />
            </div>
          )}
        </div>
      )}
      <StudentBookDialog student={book} onClose={() => setBook(null)} />
    </div>
  );
}

function WeekTab({ classId }: { classId: string }) {
  const [week, setWeek] = useState(startOfWeek(todayYmd()));
  const q = useConductWeek(classId, week);
  const send = useSendWeek(classId);
  const [dialog, setDialog] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const d = q.data;
  const rows = useMemo(() => [...(d?.rows ?? [])].sort((a, b) => a.rank - b.rank || (a.number ?? 0) - (b.number ?? 0)), [d]);
  const best = rows.filter((r) => r.total > 0 && r.rank <= 3);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" className="px-2" aria-label="Tuần trước" onClick={() => setWeek(addDays(week, -7))}>
          <ChevronLeft aria-hidden className="size-4" />
        </Button>
        <span className="tabular min-w-36 text-center font-semibold text-navy-900">
          {dayMonth(week)} – {dmy(addDays(week, 6))}
        </span>
        <Button variant="secondary" className="px-2" aria-label="Tuần sau" disabled={week >= startOfWeek(todayYmd())} onClick={() => setWeek(addDays(week, 7))}>
          <ChevronRight aria-hidden className="size-4" />
        </Button>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <Button
            variant="secondary"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await downloadFile(`/conduct/classes/${classId}/week/export?week=${week}`, 'Tong_ket_tuan.xlsx');
              } catch (e) {
                toast.error(errMsg(e, 'Không xuất được file'));
              } finally {
                setBusy(false);
              }
            }}
          >
            <Download aria-hidden className="size-4" /> Xuất Excel
          </Button>
          <Button onClick={() => setDialog(true)} disabled={!rows.length}>
            <Send aria-hidden className="size-4" /> Gửi cho học sinh
          </Button>
        </div>
      </div>
      {q.isError && <ErrorState className="mt-4" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={8} />}
      {d && (
        <>
          <div className="mt-4 rounded-sm border border-ivory-300 bg-white p-4">
            <p className="text-[14px]">
              Cả lớp được cộng <b className="tabular text-leaf-600">{d.totals.plus}</b> điểm ({d.totals.plusCount} lần), bị trừ <b className="tabular text-coral-600">{d.totals.minus}</b> điểm ({d.totals.minusCount} lần).
            </p>
            {best.length > 0 && (
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[14px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-navy-900">
                  <Sparkles aria-hidden className="size-4 text-amber-600" /> Tuyên dương
                </span>
                {best.slice(0, 6).map((r) => (
                  <span key={r.id}>
                    {r.fullName} <b className="tabular text-leaf-600">{signed(r.total)}</b>
                  </span>
                ))}
              </p>
            )}
          </div>
          <div className="relative mt-4 overflow-x-auto rounded-sm border border-ivory-300 bg-white">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr>
                  <Th className="!pl-3" align="center">
                    Hạng
                  </Th>
                  <Th>Học sinh</Th>
                  {d.days.map((x) => (
                    <Th key={x} align="center" className="!px-1">
                      {dowShort(x)}
                    </Th>
                  ))}
                  <Th align="center">Tổng</Th>
                  <Th align="center">Vắng</Th>
                  <Th align="center">Muộn</Th>
                  <Th className="!pr-3">Lý do</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <Td align="center" className="tabular !pl-3 !py-2 font-semibold">
                      {r.rank}
                    </Td>
                    <Td className="!py-2 font-medium">{r.fullName}</Td>
                    {r.days.map((n, i) => (
                      <Td key={i} align="center" className={cn('tabular !px-1 !py-2', pointTone(n))}>
                        {n ? signed(n) : '·'}
                      </Td>
                    ))}
                    <Td align="center" className={cn('tabular !py-2 font-serif text-[17px] font-semibold', pointTone(r.total))}>
                      {r.total ? signed(r.total) : 0}
                    </Td>
                    <Td align="center" className="tabular !py-2">
                      {r.absent || ''}
                    </Td>
                    <Td align="center" className="tabular !py-2">
                      {r.late || ''}
                    </Td>
                    <Td className="!py-2 !pr-3 text-[13px] text-muted">{r.reasons.map((x) => `${x.reason} (${signed(x.points)})`).join(', ')}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <Dialog
        open={dialog}
        onClose={() => setDialog(false)}
        size="sm"
        title="Gửi tổng kết tuần"
        description="Mỗi em nhận thông báo chỉ có điểm của chính mình, không thấy điểm của bạn."
        footer={
          <Button
            loading={send.isPending}
            onClick={async () => {
              try {
                const r = await send.mutateAsync({ week, message: message.trim() || undefined });
                if (r.sent) toast.success(`Đã gửi cho ${r.sent} em${r.already ? `, ${r.already} em đã nhận trước đó` : ''}`);
                else toast.info('Các em đã nhận tổng kết của tuần này rồi');
                setDialog(false);
                setMessage('');
              } catch (e) {
                toast.error(errMsg(e, 'Không gửi được'));
              }
            }}
          >
            <Send aria-hidden className="size-4" /> Gửi
          </Button>
        }
      >
        <Field label="Lời nhắn chung" hint="Không bắt buộc. Mỗi tuần chỉ gửi được một lần cho mỗi em.">
          {(p) => <Textarea {...p} rows={3} maxLength={500} value={message} placeholder="Ví dụ: Tuần sau lớp mình cố gắng làm đủ bài tập nhé!" onChange={(e) => setMessage(e.target.value)} />}
        </Field>
      </Dialog>
    </div>
  );
}

function HistoryTab({ d }: { d: ConductOverview }) {
  const undo = useUndoConduct();
  if (!d.recent.length) return <EmptyState icon={<History aria-hidden />} title="Chưa có lần ghi điểm nào" description="Mỗi lần cộng hoặc trừ điểm sẽ hiện ở đây để thầy cô xem lại hoặc hoàn tác." />;
  return (
    <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
      {d.recent.map((b) => (
        <li key={b.batchId} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3 sm:flex-nowrap">
          <span className={cn('tabular w-10 shrink-0 font-serif text-[20px] font-semibold leading-6', pointTone(b.points))}>{signed(b.points)}</span>
          <div className="min-w-0 flex-1">
            <p className="break-words font-medium">{b.reason}</p>
            <p className="break-words text-[13px] text-muted">{b.students.length === d.students.length && b.students.length > 1 ? 'Cả lớp' : b.students.join(', ')}</p>
            {b.note && <p className="break-words text-[13px] italic text-muted">{b.note}</p>}
          </div>
          <div className="shrink-0 text-right text-[12.5px] text-subtle max-sm:ml-auto">
            <p className="tabular">{dmy(b.date)}</p>
            {!b.mine && <p>{b.teacher}</p>}
          </div>
          {b.mine && (
            <Button
              variant="ghost"
              size="sm"
              disabled={undo.isPending}
              onClick={() => undo.mutate(b.batchId, { onSuccess: () => toast.success('Đã hoàn tác'), onError: (e) => toast.error(errMsg(e, 'Không hoàn tác được')) })}
            >
              <Undo2 aria-hidden className="size-3.5" /> Hoàn tác
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ConductPage() {
  const state = useClassParam();
  const { klass, classes, pick } = state;
  const q = useConduct(klass?.id);
  const [tab, setTab] = useState<Tab>('give');
  const d = q.data;
  return (
    <div>
      <PageHeader
        eyebrow="Lớp học"
        title="Nề nếp và khen thưởng"
        description="Chọn học sinh, chọn lý do để cộng hoặc trừ điểm. Huy hiệu được trao tự động khi các em đạt mốc."
        actions={klass && <ClassSelect classes={classes} value={klass.id} onChange={pick} />}
      />
      {!klass ? (
        <ClassGate state={state} />
      ) : (
        <>
          <div role="tablist" className="mt-5 flex gap-1 overflow-x-auto border-b border-ivory-300">
            {(
              [
                ['give', 'Ghi điểm'],
                ['week', 'Tổng kết tuần'],
                ['history', 'Lịch sử'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={cn('-mb-px shrink-0 border-b-2 px-4 py-2 text-[14px] font-medium', tab === k ? 'border-navy-900 text-navy-900' : 'border-transparent text-muted hover:text-ink')}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mt-5">
            {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
            {q.isPending && <ListSkeleton rows={6} />}
            {d && !d.students.length && <EmptyState title="Lớp chưa có học sinh" description="Thêm học sinh ở trang Lớp học." />}
            {d && d.students.length > 0 && (tab === 'give' ? <GiveTab key={klass.id} d={d} classId={klass.id} /> : tab === 'week' ? <WeekTab key={klass.id} classId={klass.id} /> : <HistoryTab d={d} />)}
          </div>
        </>
      )}
    </div>
  );
}

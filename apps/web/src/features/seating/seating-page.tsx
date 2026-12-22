'use client';

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Armchair, ArrowUpDown, CheckCheck, ClipboardCheck, Copy, Dices, ListOrdered, Pencil, Pin, PinOff, Plus, Printer, RotateCw, Save, Star, Trash2, Undo2, UserMinus, VenusAndMars } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { arrangeSeats, CONDUCT_PRESETS, defaultSeating, moveSeat, normalizeSeating, openSeats, rotateSeats, seatKey, SEAT_MAX_COLS, SEAT_MAX_ROWS, type SeatingLayout, type SeatStrategy } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { errMsg } from '@/features/assignments/shared-ui';
import { STATUS_INFO, STATUS_ORDER, useAttendanceDay, useSaveAttendance, type AttendanceStatus } from '@/features/attendance/api';
import { ClassGate, ClassSelect, useClassParam } from '@/features/class-tools/class-picker';
import { AddStudentDialog } from '@/features/classes/add-student-dialog';
import { CredentialsSheet } from '@/features/classes/credentials-sheet';
import { useConduct } from '@/features/conduct/api';
import { useGivePoints } from '@/features/conduct/conduct-page';
import { pointTone, signed } from '@/features/conduct/conduct-parts';
import { dmy, todayYmd } from '@/features/schedule/week-utils';
import { cn } from '@/lib/cn';
import type { EnrollResult } from '@/types/api';
import { useSeating, useSeatingMutations, type SeatingData, type SeatingPlanItem, type SeatingStudent } from './api';
import { SeatGrid } from './seat-grid';

type Mode = 'edit' | 'attendance' | 'points';

/** Đưa một em vào ghế. Chế độ xếp chỗ tự truyền hàm riêng để còn hoàn tác được. */
type Place = (studentId: string, key: string) => void;
type OnAdd = (key: string, place?: Place) => void;

function StudentChips({ list, selected, look, onPick }: { list: SeatingStudent[]; selected?: string | null; look?: (s: SeatingStudent) => { className?: string }; onPick: (s: SeatingStudent) => void }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {list.map((s) => (
        <li key={s.id}>
          <button
            type="button"
            aria-pressed={selected === s.id}
            onClick={() => onPick(s)}
            className={cn('min-h-9 rounded-xs border px-2.5 py-1 text-[13px]', look?.(s).className ?? 'border-ivory-300 bg-white hover:border-navy-300', selected === s.id && 'border-navy-700 ring-2 ring-navy-700')}
          >
            {s.fullName}
          </button>
        </li>
      ))}
    </ul>
  );
}

// ───────────────────────── Xếp chỗ ─────────────────────────

function Editor({ data, plan, flipped, onAdd }: { data: SeatingData; plan: SeatingPlanItem; flipped: boolean; onAdd: OnAdd }) {
  const { save } = useSeatingMutations(data.class.id);
  const saveRef = useRef(save.mutateAsync);
  saveRef.current = save.mutateAsync;
  const [layout, setLayout] = useState(plan.layout);
  const [past, setPast] = useState<SeatingLayout[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [editOff, setEditOff] = useState(false);
  const [state, setState] = useState<'saved' | 'saving' | 'dirty' | 'error'>('saved');
  const latest = useRef(layout);
  latest.current = layout;
  const pending = useRef(false);

  const students = useMemo(() => new Map(data.students.map((s) => [s.id, s])), [data.students]);
  const seated = useMemo(() => new Set(Object.values(layout.seats)), [layout.seats]);
  const waiting = data.students.filter((s) => !seated.has(s.id));
  const sel = picked ? (students.get(picked) ?? null) : null;

  const change = useCallback((next: SeatingLayout) => {
    if (next === latest.current) return;
    const before = latest.current;
    setPast((p) => [...p.slice(-29), before]);
    setLayout(next);
    pending.current = true;
    setState('dirty');
  }, []);

  const flush = useCallback(async () => {
    if (!pending.current) return;
    pending.current = false;
    setState('saving');
    const sent = latest.current;
    try {
      await saveRef.current({ id: plan.id, layout: sent });
      if (latest.current === sent) setState('saved');
    } catch (e) {
      pending.current = true;
      setState('error');
      toast.error(errMsg(e, 'Không lưu được sơ đồ'));
    }
  }, [plan.id]);

  // Tự lưu sau khi ngừng tay; rời trang giữa chừng cũng lưu nốt
  useEffect(() => {
    if (!pending.current) return;
    const t = setTimeout(() => void flush(), 900);
    return () => clearTimeout(t);
  }, [layout, flush]);
  useEffect(() => () => void flush(), [flush]);

  const onDrop = useCallback(
    (id: string, k: string) => {
      change(moveSeat(latest.current, id, k));
      setPicked(null);
    },
    [change],
  );

  const onSeat = (k: string, s: SeatingStudent | null) => {
    if (editOff) {
      const off = layout.off.includes(k) ? layout.off.filter((x) => x !== k) : [...layout.off, k];
      return change(normalizeSeating({ ...layout, off }, data.students.map((x) => x.id)));
    }
    if (picked && picked !== s?.id) return onDrop(picked, k);
    if (!s) return onAdd(k, onDrop);
    setPicked(s && picked !== s.id ? s.id : null);
  };

  const resize = (p: Partial<SeatingLayout>) => change(normalizeSeating({ ...layout, ...p }, data.students.map((x) => x.id)));
  const auto = (how: SeatStrategy) => {
    change(arrangeSeats(layout, data.students, how));
    setPicked(null);
  };
  const noGender = data.students.every((s) => !s.gender);
  const short = openSeats(layout).length < data.students.length;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_290px]">
      <div className="min-w-0 space-y-4">
        <div className="flex min-h-9 flex-wrap items-center gap-2 text-[13.5px]">
          {sel ? (
            <>
              <span>
                Đang chọn <b>{sel.fullName}</b>. Chạm một chỗ để chuyển tới.
              </span>
              {seated.has(sel.id) && (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => change({ ...layout, pinned: layout.pinned.includes(sel.id) ? layout.pinned.filter((x) => x !== sel.id) : [...layout.pinned, sel.id] })}
                  >
                    {layout.pinned.includes(sel.id) ? <PinOff aria-hidden className="size-3.5" /> : <Pin aria-hidden className="size-3.5" />}
                    {layout.pinned.includes(sel.id) ? 'Bỏ giữ chỗ' : 'Giữ chỗ này'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      change(moveSeat(layout, sel.id, null));
                      setPicked(null);
                    }}
                  >
                    <UserMinus aria-hidden className="size-3.5" /> Đưa ra ngoài
                  </Button>
                </>
              )}
            </>
          ) : (
            <span className="text-muted">{editOff ? 'Chạm vào ghế để bỏ hoặc thêm ghế.' : 'Kéo thả để đổi chỗ, hoặc chạm một em rồi chạm chỗ mới. Bấm ghế trống để thêm học sinh.'}</span>
          )}
          <span className="ml-auto flex items-center gap-2">
            <span role="status" className={cn('text-[12.5px]', state === 'error' ? 'text-critical' : 'text-subtle')}>
              {state === 'saved' ? 'Đã lưu' : state === 'error' ? 'Chưa lưu được' : 'Đang lưu…'}
            </span>
            {state === 'error' && (
              <Button size="sm" onClick={() => void flush()}>
                <Save aria-hidden className="size-3.5" /> Lưu lại
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              disabled={!past.length}
              onClick={() => {
                setLayout(past[past.length - 1]);
                setPast(past.slice(0, -1));
                pending.current = true;
                setState('dirty');
              }}
            >
              <Undo2 aria-hidden className="size-3.5" /> Hoàn tác
            </Button>
          </span>
        </div>
        <SeatGrid layout={layout} students={students} flipped={flipped} selected={picked} editOff={editOff} canAdd={!editOff && !picked} onSeat={onSeat} onDrop={editOff ? undefined : onDrop} />
        {waiting.length > 0 && (
          <section className="rounded-sm border border-amber-600/30 bg-amber-100/50 p-3">
            <h2 className="mb-2 text-[13.5px] font-semibold">Chưa có chỗ ({waiting.length} em)</h2>
            <StudentChips list={waiting} selected={picked} onPick={(s) => setPicked(picked === s.id ? null : s.id)} />
            {short && <p className="mt-2 text-[13px] text-warning">Sơ đồ có ít ghế hơn sĩ số. Tăng số bàn hoặc số cột.</p>}
          </section>
        )}
      </div>

      <aside className="space-y-4">
        <section className="rounded-sm border border-ivory-300 bg-white p-4">
          <h2 className="font-semibold text-navy-900">Xếp nhanh</h2>
          <p className="mb-3 text-[12.5px] text-muted">Các em được giữ chỗ không bị chuyển.</p>
          <div className="grid gap-1.5">
            <Button variant="secondary" className="justify-start" onClick={() => auto('NUMBER')}>
              <ListOrdered aria-hidden className="size-4" /> Theo số thứ tự
            </Button>
            <Button variant="secondary" className="justify-start" onClick={() => auto('RANDOM')}>
              <Dices aria-hidden className="size-4" /> Ngẫu nhiên
            </Button>
            <Button variant="secondary" className="justify-start" disabled={noGender} title={noGender ? 'Hồ sơ học sinh chưa ghi giới tính' : undefined} onClick={() => auto('MIXED')}>
              <VenusAndMars aria-hidden className="size-4" /> Xen kẽ nam nữ
            </Button>
            <Button variant="secondary" className="justify-start" disabled={!seated.size} onClick={() => change(rotateSeats(layout))}>
              <RotateCw aria-hidden className="size-4" /> Lùi mỗi dãy một bàn
            </Button>
          </div>
        </section>
        <section className="space-y-3 rounded-sm border border-ivory-300 bg-white p-4">
          <h2 className="font-semibold text-navy-900">Phòng học</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Số bàn dọc">
              {(p) => (
                <Select {...p} value={layout.rows} onChange={(e) => resize({ rows: Number(e.target.value) })}>
                  {Array.from({ length: SEAT_MAX_ROWS }, (_, i) => (
                    <option key={i}>{i + 1}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Số cột ghế">
              {(p) => (
                <Select {...p} value={layout.cols} onChange={(e) => resize({ cols: Number(e.target.value) })}>
                  {Array.from({ length: SEAT_MAX_COLS }, (_, i) => (
                    <option key={i}>{i + 1}</option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          {layout.cols > 1 && (
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-medium">Lối đi sau cột</legend>
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: layout.cols - 1 }, (_, i) => {
                  const on = layout.aisles.includes(i);
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={on}
                      onClick={() => resize({ aisles: on ? layout.aisles.filter((x) => x !== i) : [...layout.aisles, i] })}
                      className={cn('tabular size-9 rounded-xs border text-[13px] font-semibold', on ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 hover:border-navy-300')}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}
          <Field label="Bàn giáo viên">
            {(p) => (
              <Select {...p} value={layout.desk} onChange={(e) => resize({ desk: e.target.value as SeatingLayout['desk'] })}>
                <option value="left">Bên trái bảng</option>
                <option value="center">Giữa</option>
                <option value="right">Bên phải bảng</option>
              </Select>
            )}
          </Field>
          <label className="flex items-center gap-2 text-[13.5px]">
            <input
              type="checkbox"
              className="size-4 accent-navy-700"
              checked={editOff}
              onChange={(e) => {
                setEditOff(e.target.checked);
                setPicked(null);
              }}
            />
            Thêm hoặc bỏ từng ghế
          </label>
        </section>
      </aside>
    </div>
  );
}

// ───────────────────────── Điểm danh trên sơ đồ ─────────────────────────

const CYCLE: AttendanceStatus[] = ['PRESENT', 'LATE', 'EXCUSED_ABSENT', 'UNEXCUSED_ABSENT'];

function AttendanceMode({ data, plan, flipped, onAdd }: { data: SeatingData; plan: SeatingPlanItem; flipped: boolean; onAdd: OnAdd }) {
  const today = todayYmd();
  const [entry, setEntry] = useState<string | null>(null);
  const q = useAttendanceDay(data.class.id, today, entry);
  const save = useSaveAttendance(data.class.id);
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [dirty, setDirty] = useState(false);
  const lessons = q.data?.lessons;

  // Có tiết hôm nay thì chọn sẵn tiết đầu
  useEffect(() => {
    if (lessons?.length && entry === null) setEntry(lessons[0].id);
  }, [lessons, entry]);
  useEffect(() => {
    if (!q.data || dirty) return;
    setMarks(Object.fromEntries(q.data.students.filter((s) => s.status).map((s) => [s.id, s.status!])));
  }, [q.data, dirty]);

  const students = useMemo(() => new Map(data.students.map((s) => [s.id, s])), [data.students]);
  const seated = new Set(Object.values(plan.layout.seats));
  const outside = data.students.filter((s) => !seated.has(s.id));
  const tap = (s: SeatingStudent) => {
    const cur = marks[s.id];
    setMarks({ ...marks, [s.id]: cur ? CYCLE[(CYCLE.indexOf(cur) + 1) % CYCLE.length] : 'PRESENT' });
    setDirty(true);
  };
  const look = (s: SeatingStudent) => {
    const m = marks[s.id];
    return m ? { className: STATUS_INFO[m].solid, label: STATUS_INFO[m].label } : { label: 'chưa điểm danh' };
  };
  const count = (st: AttendanceStatus) => data.students.filter((s) => marks[s.id] === st).length;
  const left = data.students.filter((s) => !marks[s.id]).length;
  const locked = q.data?.session?.status === 'FINALIZED';

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <ListSkeleton rows={6} />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">Hôm nay, {dmy(today)}</span>
        {!!lessons?.length && (
          <Select
            aria-label="Tiết"
            className="!w-auto"
            value={entry ?? ''}
            onChange={(e) => {
              setDirty(false);
              setMarks({});
              setEntry(e.target.value);
            }}
          >
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                Tiết {l.period} · {l.startTime} · {l.subject}
              </option>
            ))}
          </Select>
        )}
        <Button
          variant="secondary"
          disabled={!left}
          onClick={() => {
            setMarks({ ...Object.fromEntries(data.students.map((s) => [s.id, 'PRESENT' as const])), ...marks });
            setDirty(true);
          }}
        >
          <CheckCheck aria-hidden className="size-4" /> Các em còn lại có mặt
        </Button>
        <Button
          className="sm:ml-auto"
          loading={save.isPending}
          disabled={!dirty}
          onClick={async () => {
            try {
              await save.mutateAsync({ date: today, timetableEntryId: entry ?? undefined, records: Object.entries(marks).map(([studentId, status]) => ({ studentId, status })) });
              setDirty(false);
              toast.success('Đã lưu điểm danh');
            } catch (e) {
              toast.error(errMsg(e, 'Không lưu được điểm danh'));
            }
          }}
        >
          <ClipboardCheck aria-hidden className="size-4" /> Lưu điểm danh
        </Button>
      </div>
      {locked && <p className="rounded-xs bg-warning-soft px-3 py-2 text-[13.5px] text-warning">Buổi này đã chốt. Lần sửa của thầy cô vẫn được lưu kèm lịch sử thay đổi.</p>}
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px]">
        <span className="text-muted">Chạm để đổi:</span>
        {STATUS_ORDER.filter((s) => CYCLE.includes(s)).map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <i className={cn('size-3 rounded-xs', STATUS_INFO[s].solid)} /> {STATUS_INFO[s].label} <b className="tabular">{count(s)}</b>
          </span>
        ))}
        {left > 0 && <span className="text-muted">Chưa điểm danh {left}</span>}
      </p>
      <SeatGrid layout={plan.layout} students={students} flipped={flipped} look={look} canAdd onSeat={(k, s) => (s ? tap(s) : onAdd(k))} />
      {outside.length > 0 && (
        <section>
          <h2 className="mb-2 text-[13.5px] font-semibold">Chưa có trong sơ đồ</h2>
          <StudentChips list={outside} look={look} onPick={tap} />
        </section>
      )}
    </div>
  );
}

// ───────────────────────── Cộng điểm trên sơ đồ ─────────────────────────

function PointsMode({ data, plan, flipped, onAdd }: { data: SeatingData; plan: SeatingPlanItem; flipped: boolean; onAdd: OnAdd }) {
  const q = useConduct(data.class.id);
  const { give, pending } = useGivePoints(data.class.id);
  const [who, setWho] = useState<SeatingStudent | null>(null);
  const students = useMemo(() => new Map(data.students.map((s) => [s.id, s])), [data.students]);
  const today = new Map((q.data?.students ?? []).map((s) => [s.id, s.today]));
  const seated = new Set(Object.values(plan.layout.seats));
  const outside = data.students.filter((s) => !seated.has(s.id));
  const look = (s: SeatingStudent) => {
    const n = today.get(s.id) ?? 0;
    return n ? { tag: <b className={cn('tabular rounded-full bg-ivory-100 px-1.5 text-[12px]', pointTone(n))}>{signed(n)}</b>, label: `hôm nay ${signed(n)} điểm` } : {};
  };
  return (
    <div className="space-y-4">
      <p className="text-[13.5px] text-muted">Chạm vào một em để cộng hoặc trừ điểm. Số trên ghế là điểm hôm nay.</p>
      <SeatGrid layout={plan.layout} students={students} flipped={flipped} look={look} canAdd onSeat={(k, s) => (s ? setWho(s) : onAdd(k))} />
      {outside.length > 0 && <StudentChips list={outside} onPick={setWho} />}
      <Dialog open={!!who} onClose={() => setWho(null)} title={who?.fullName ?? ''} description="Chọn lý do">
        <div className="flex flex-wrap gap-2">
          {CONDUCT_PRESETS.map((p) => (
            <Button
              key={p.reason}
              variant="secondary"
              disabled={pending}
              className="h-auto min-h-10 max-w-full whitespace-normal text-left"
              onClick={async () => {
                if (who && (await give({ studentIds: [who.id], points: p.points, reason: p.reason }, who.fullName))) setWho(null);
              }}
            >
              <b className={cn('tabular', pointTone(p.points))}>{signed(p.points)}</b> {p.reason}
            </Button>
          ))}
        </div>
      </Dialog>
    </div>
  );
}

// ───────────────────────── In ─────────────────────────

function PrintSheet({ data, plan, flipped }: { data: SeatingData; plan: SeatingPlanItem; flipped: boolean }) {
  const { rows, cols, seats, off, aisles } = plan.layout;
  const names = new Map(data.students.map((s) => [s.id, s]));
  const idx = (n: number) => Array.from({ length: n }, (_, i) => (flipped ? n - 1 - i : i));
  const board = <div className="my-3 border border-black py-1 text-center text-[13px] font-semibold">BẢNG</div>;
  return (
    <div className="print-area hidden bg-white p-2 text-black">
      <style>{'@media print { @page { size: A4 landscape; margin: 10mm; } }'}</style>
      <h1 className="text-center font-serif text-[22px] font-semibold">SƠ ĐỒ CHỖ NGỒI LỚP {data.class.name.toUpperCase()}</h1>
      <p className="text-center text-[13px]">
        {plan.name}
        {data.class.room ? ` · ${data.class.room}` : ''} · Sĩ số {data.students.length} · {dmy(todayYmd())}
      </p>
      {!flipped && board}
      <table className="w-full table-fixed border-separate border-spacing-1 text-center text-[12px]">
        <tbody>
          {idx(rows).map((r) => (
            <tr key={r}>
              {idx(cols).map((c, i) => {
                const k = seatKey(r, c);
                const s = names.get(seats[k] ?? '');
                const gap = i < cols - 1 && aisles.includes(flipped ? c - 1 : c);
                return (
                  <Fragment key={k}>
                  <td className={cn('h-16 align-middle', !off.includes(k) && 'border border-black')}>
                    {s && (
                      <>
                        <b>{s.fullName}</b>
                        <br />
                        {s.number ?? ''}
                      </>
                    )}
                  </td>
                  {gap && <td className="w-5" />}
                  </Fragment>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {flipped && board}
    </div>
  );
}

// ───────────────────────── Trang ─────────────────────────

function Workspace({ data }: { data: SeatingData }) {
  const m = useSeatingMutations(data.class.id);
  const [planId, setPlanId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('edit');
  const [flipped, setFlipped] = useState(false);
  const [naming, setNaming] = useState<{ kind: 'new' | 'rename' | 'copy'; name: string } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [adding, setAdding] = useState<{ key: string; place?: Place } | null>(null);
  const [account, setAccount] = useState<EnrollResult['credentials'] | null>(null);
  const qc = useQueryClient();
  const plan = data.plans.find((p) => p.id === planId) ?? data.plans[0] ?? null;

  const create = async (name: string, layout: SeatingLayout) => {
    try {
      const p = await m.create.mutateAsync({ name, layout });
      setPlanId(p.id);
      return true;
    } catch (e) {
      toast.error(errMsg(e, 'Không tạo được sơ đồ'));
      return false;
    }
  };

  if (!plan)
    return (
      <EmptyState
        className="mt-8"
        icon={<Armchair aria-hidden />}
        title={`Lớp ${data.class.name} chưa có sơ đồ chỗ ngồi`}
        description={
          data.students.length
            ? 'Bắt đầu với các em ngồi theo số thứ tự, sau đó kéo thả để đổi chỗ.'
            : 'Lớp chưa có học sinh. Thầy cô tạo sơ đồ trống rồi bấm vào từng ghế để thêm học sinh.'
        }
        action={
          <Button loading={m.create.isPending} onClick={() => create('Sơ đồ chính', arrangeSeats(defaultSeating(data.students.length || 40), data.students, 'NUMBER'))}>
            <Plus aria-hidden className="size-4" /> Tạo sơ đồ
          </Button>
        }
      />
    );

  const onAdd: OnAdd = (key, place) => setAdding({ key, place });
  const sit = async (to: { key: string; place?: Place }, studentId: string) => {
    if (to.place) return to.place(studentId, to.key);
    try {
      await m.save.mutateAsync({ id: plan.id, layout: moveSeat(plan.layout, studentId, to.key) });
    } catch (e) {
      toast.error(errMsg(e, 'Chưa xếp được chỗ cho em này'));
    }
  };
  const onAdded = async (to: { key: string; place?: Place }, r: EnrollResult) => {
    if (r.credentials.length) setAccount(r.credentials);
    // Tải lại danh sách lớp trước để ghế có tên và số thứ tự, rồi mới xếp chỗ
    await qc.invalidateQueries({ queryKey: ['seating', data.class.id] });
    for (const k of ['attendance', 'conduct', 'parents']) void qc.invalidateQueries({ queryKey: [k] });
    const made = r.credentials[0] ?? r.enrolled[0];
    if (made) await sit(to, made.studentId);
  };
  const taken = new Set(Object.values(plan.layout.seats));
  const waiting = data.students.filter((s) => !taken.has(s.id));
  const [row, col] = (adding?.key ?? '0-0').split('-').map(Number);

  const modes = [
    ['edit', 'Xếp chỗ', Armchair],
    ['attendance', 'Điểm danh', ClipboardCheck],
    ['points', 'Cộng điểm', Star],
  ] as const;
  return (
    <div className="mt-5 space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Chế độ" className="flex rounded-xs border border-ivory-300 bg-white p-0.5">
          {modes.map(([k, label, Icon]) => (
            <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={cn('inline-flex h-9 items-center gap-1.5 rounded-xs px-2.5 text-[13.5px] font-medium sm:px-3', mode === k ? 'bg-navy-900 text-ivory-50' : 'text-muted hover:text-ink')}>
              <Icon aria-hidden className="size-4 max-sm:hidden" /> {label}
            </button>
          ))}
        </div>
        <Button variant="secondary" aria-pressed={flipped} onClick={() => setFlipped(!flipped)}>
          <ArrowUpDown aria-hidden className="size-4" /> {flipped ? 'Nhìn từ bàn giáo viên' : 'Nhìn từ cuối lớp'}
        </Button>
        <Button variant="secondary" onClick={() => window.print()}>
          <Printer aria-hidden className="size-4" /> In
        </Button>
        <div className="flex flex-wrap items-center gap-1 lg:ml-auto">
          <Select aria-label="Sơ đồ" className="!w-auto max-w-44" value={plan.id} onChange={(e) => setPlanId(e.target.value)}>
            {data.plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <Button variant="ghost" size="sm" className="px-2" aria-label="Đổi tên sơ đồ" title="Đổi tên" onClick={() => setNaming({ kind: 'rename', name: plan.name })}>
            <Pencil aria-hidden className="size-4" />
          </Button>
          <Button variant="ghost" size="sm" className="px-2" aria-label="Nhân bản sơ đồ" title="Nhân bản" onClick={() => setNaming({ kind: 'copy', name: `${plan.name} (2)` })}>
            <Copy aria-hidden className="size-4" />
          </Button>
          <Button variant="ghost" size="sm" className="px-2" aria-label="Xóa sơ đồ" title="Xóa" onClick={() => setRemoving(true)}>
            <Trash2 aria-hidden className="size-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setNaming({ kind: 'new', name: 'Phòng máy' })}>
            <Plus aria-hidden className="size-4" /> Sơ đồ mới
          </Button>
        </div>
      </div>

      {mode === 'edit' && <Editor key={plan.id} data={data} plan={plan} flipped={flipped} onAdd={onAdd} />}
      {mode === 'attendance' && <AttendanceMode data={data} plan={plan} flipped={flipped} onAdd={onAdd} />}
      {mode === 'points' && <PointsMode data={data} plan={plan} flipped={flipped} onAdd={onAdd} />}
      {/* Đang in phiếu tài khoản thì không in kèm sơ đồ */}
      {!account && <PrintSheet data={data} plan={plan} flipped={flipped} />}

      {adding && (
        <AddStudentDialog
          open
          onClose={() => setAdding(null)}
          classId={data.class.id}
          className={data.class.name}
          title={`Thêm học sinh vào bàn ${row + 1}, cột ${col + 1}`}
          intro={
            waiting.length > 0 && (
              <section className="mb-5 border-b border-ivory-300 pb-4">
                <h3 className="mb-2 text-[13.5px] font-semibold">Em đã có trong lớp nhưng chưa có chỗ</h3>
                <StudentChips
                  list={waiting}
                  onPick={(s) => {
                    setAdding(null);
                    void sit(adding, s.id);
                  }}
                />
                <h3 className="mt-4 text-[13.5px] font-semibold">Hoặc thêm học sinh mới vào lớp {data.class.name}</h3>
              </section>
            )
          }
          onResult={(r) => void onAdded(adding, r)}
        />
      )}
      <CredentialsSheet credentials={account} onClose={() => setAccount(null)} />

      <Dialog open={!!naming} onClose={() => setNaming(null)} size="sm" title={naming?.kind === 'rename' ? 'Đổi tên sơ đồ' : 'Sơ đồ mới'}>
        {naming && (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const name = naming.name.trim();
              if (naming.kind === 'rename') {
                try {
                  await m.save.mutateAsync({ id: plan.id, name });
                } catch (err) {
                  return void toast.error(errMsg(err, 'Không đổi được tên'));
                }
              } else if (!(await create(name, naming.kind === 'copy' ? plan.layout : arrangeSeats(defaultSeating(data.students.length), data.students, 'NUMBER')))) return;
              setNaming(null);
            }}
          >
            <Field label="Tên sơ đồ">{(p) => <Input {...p} autoFocus maxLength={80} value={naming.name} onChange={(e) => setNaming({ ...naming, name: e.target.value })} />}</Field>
            <Button type="submit" disabled={!naming.name.trim()} loading={m.create.isPending || m.save.isPending}>
              Lưu
            </Button>
          </form>
        )}
      </Dialog>
      <ConfirmDialog
        open={removing}
        onClose={() => setRemoving(false)}
        tone="danger"
        title={`Xóa sơ đồ “${plan.name}”?`}
        confirmLabel="Xóa"
        loading={m.remove.isPending}
        description="Điểm danh và điểm nề nếp đã ghi không bị ảnh hưởng."
        onConfirm={async () => {
          try {
            await m.remove.mutateAsync(plan.id);
            setRemoving(false);
            setPlanId(null);
          } catch (e) {
            toast.error(errMsg(e, 'Không xóa được'));
          }
        }}
      />
    </div>
  );
}

export function SeatingPage() {
  const state = useClassParam();
  const { klass, classes, pick } = state;
  const q = useSeating(klass?.id);
  return (
    <div>
      <PageHeader
        eyebrow="Lớp học"
        title="Sơ đồ chỗ ngồi"
        description="Xếp chỗ, điểm danh và cộng điểm ngay trên sơ đồ lớp."
        actions={klass && <ClassSelect classes={classes} value={klass.id} onChange={pick} />}
      />
      {!klass && <ClassGate state={state} />}
      {klass && q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}
      {klass && q.isPending && <ListSkeleton rows={8} />}
      {klass && q.data && <Workspace key={klass.id} data={q.data} />}
    </div>
  );
}

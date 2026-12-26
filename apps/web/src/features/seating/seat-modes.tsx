'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckCheck, ClipboardCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useReasons } from '@/features/settings/api';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Select } from '@/components/ui/field';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { errMsg } from '@/features/assignments/shared-ui';
import { STATUS_INFO, STATUS_ORDER, useAttendanceDay, useSaveAttendance, type AttendanceStatus } from '@/features/attendance/api';
import { useConduct } from '@/features/conduct/api';
import { useGivePoints } from '@/features/conduct/conduct-page';
import { pointTone, signed } from '@/features/conduct/conduct-parts';
import { dmy, todayYmd } from '@/features/schedule/week-utils';
import { cn } from '@/lib/cn';
import type { SeatingData, SeatingPlanItem, SeatingStudent } from './api';
import { SeatGrid } from './seat-grid';

/** Đưa một em vào ghế. Chế độ xếp chỗ tự truyền hàm riêng để còn hoàn tác được. */
export type Place = (studentId: string, key: string) => void;
export type OnAdd = (key: string, place?: Place) => void;

interface ModeProps {
  data: SeatingData;
  plan: Pick<SeatingPlanItem, 'layout'>;
  flipped: boolean;
  /** Không truyền = ghế trống không bấm được */
  onAdd?: OnAdd;
  /** id học sinh → số thứ tự đang chờ giúp */
  hands?: Map<string, number>;
}

export function StudentChips({ list, selected, look, onPick }: { list: SeatingStudent[]; selected?: string | null; look?: (s: SeatingStudent) => { className?: string }; onPick: (s: SeatingStudent) => void }) {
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

// ───────────────────────── Điểm danh trên sơ đồ ─────────────────────────

const CYCLE: AttendanceStatus[] = ['PRESENT', 'LATE', 'EXCUSED_ABSENT', 'UNEXCUSED_ABSENT'];

export function AttendanceMode({
  data,
  plan,
  flipped,
  onAdd,
  hands,
  lesson,
  onDirty,
}: ModeProps & {
  /** Điểm danh đúng tiết này (màn hình Vào tiết); không truyền thì chọn trong các tiết hôm nay */
  lesson?: { id: string; date: string };
  onDirty?: (dirty: boolean) => void;
}) {
  const today = lesson?.date ?? todayYmd();
  const [entry, setEntry] = useState<string | null>(lesson?.id ?? null);
  const q = useAttendanceDay(data.class.id, today, entry);
  const save = useSaveAttendance(data.class.id);
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [dirty, setDirty] = useState(false);
  const lessons = q.data?.lessons;
  useEffect(() => onDirty?.(dirty), [dirty, onDirty]);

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
    const hand = hands?.get(s.id);
    return m ? { className: m === 'PRESENT' ? 'border-leaf-600/40 bg-leaf-100 text-leaf-600' : STATUS_INFO[m].solid, label: STATUS_INFO[m].label, hand } : { label: 'chưa điểm danh', hand };
  };
  const count = (st: AttendanceStatus) => data.students.filter((s) => marks[s.id] === st).length;
  const left = data.students.filter((s) => !marks[s.id]).length;
  const locked = q.data?.session?.status === 'FINALIZED';

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <ListSkeleton rows={6} />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {!lesson && <span className="font-medium">Hôm nay, {dmy(today)}</span>}
        {!lesson && !!lessons?.length && (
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
      <SeatGrid layout={plan.layout} students={students} flipped={flipped} look={look} canAdd={!!onAdd} onSeat={(k, s) => (s ? tap(s) : onAdd?.(k))} />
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

export function PointsMode({ data, plan, flipped, onAdd, hands, date }: ModeProps & { /** Ghi cho ngày này; không truyền = hôm nay */ date?: string }) {
  const q = useConduct(data.class.id);
  const { give, pending } = useGivePoints(data.class.id);
  const reasons = useReasons();
  const [who, setWho] = useState<SeatingStudent | null>(null);
  const students = useMemo(() => new Map(data.students.map((s) => [s.id, s])), [data.students]);
  const past = !!date && date !== todayYmd();
  const today = new Map(past ? [] : (q.data?.students ?? []).map((s) => [s.id, s.today]));
  const seated = new Set(Object.values(plan.layout.seats));
  const outside = data.students.filter((s) => !seated.has(s.id));
  const look = (s: SeatingStudent) => {
    const n = today.get(s.id) ?? 0;
    const hand = hands?.get(s.id);
    return n ? { hand, tag: <b className={cn('tabular rounded-full bg-ivory-100 px-1.5 text-[12px]', pointTone(n))}>{signed(n)}</b>, label: `hôm nay ${signed(n)} điểm` } : { hand };
  };
  return (
    <div className="space-y-4">
      <p className="text-[13.5px] text-muted">Chạm vào một em để cộng hoặc trừ điểm. {past ? `Điểm được ghi cho ngày ${dmy(date)}.` : 'Số trên ghế là điểm hôm nay.'}</p>
      <SeatGrid layout={plan.layout} students={students} flipped={flipped} look={look} canAdd={!!onAdd} onSeat={(k, s) => (s ? setWho(s) : onAdd?.(k))} />
      {outside.length > 0 && <StudentChips list={outside} onPick={setWho} />}
      <Dialog open={!!who} onClose={() => setWho(null)} title={who?.fullName ?? ''} description="Chọn lý do">
        <div className="flex flex-wrap gap-2">
          {reasons.map((p) => (
            <Button
              key={p.reason}
              variant="secondary"
              disabled={pending}
              className="h-auto min-h-10 max-w-full whitespace-normal text-left"
              onClick={async () => {
                if (who && (await give({ studentIds: [who.id], points: p.points, reason: p.reason, ...(past ? { date } : {}) }, who.fullName))) setWho(null);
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
